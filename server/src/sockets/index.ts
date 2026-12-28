import { Server } from 'socket.io';
import type { Server as HttpServer } from 'http';
import { db } from '../config/db';
import { isAllowedOrigin } from '../utils/corsOrigin';
import { verifyAccessToken } from '../utils/jwt';
import { setIO, userRoom } from './io';
import { markConversationRead } from '../services/message.service';
import { canUserCall } from '../services/callPrivacy.service';
import {
  activityForUsers,
  addConnection,
  clearActivity,
  removeConnection,
  isOnline,
  setActivity,
} from './presence';

const identityCache = new Map<string, { displayName: string; username: string; at: number }>();
async function typerIdentity(userId: string) {
  const hit = identityCache.get(userId);
  if (hit && Date.now() - hit.at < 5 * 60_000) return { displayName: hit.displayName, username: hit.username };
  const u = await db.user
    .findUnique({ where: { id: userId }, select: { displayName: true, username: true } })
    .catch(() => null);
  const value = { displayName: u?.displayName ?? '', username: u?.username ?? '' };
  identityCache.set(userId, { ...value, at: Date.now() });
  return value;
}

// REST messaging routes reject blocks and unknown conversations; realtime
// signals must enforce the same rule so a blocked user cannot bypass it.
async function canDirectlyContact(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const [userAId, userBId] = a < b ? [a, b] : [b, a];
  const [blocked, conversation] = await Promise.all([
    db.block.findFirst({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
      select: { id: true },
    }),
    db.conversation.findUnique({
      where: { userAId_userBId: { userAId, userBId } },
      select: { id: true },
    }),
  ]).catch(() => [null, null] as const);
  return !blocked && Boolean(conversation);
}

// Initialises Socket.io on top of the existing HTTP server.
// Authentication: the client passes its access token via `auth.token` in the
// handshake; we verify it and attach the user id to the socket.
export function initSockets(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('Authentication required'));
    try {
      socket.data.userId = verifyAccessToken(token).sub;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    const joinedCommunities = new Set<string>();
    socket.join(userRoom(userId));

    // Presence: announce online status on the first connection for this user.
    if (addConnection(userId)) {
      io.emit('presence:update', { userId, online: true });
    }

    // Reply with the current online state for a set of user ids.
    socket.on('presence:get', ({ userIds }: { userIds: string[] }) => {
      const requested = Array.isArray(userIds) ? userIds.filter((id) => typeof id === 'string').slice(0, 200) : [];
      const online = requested.filter(isOnline);
      socket.emit('presence:state', { online, activities: activityForUsers(requested) });
    });

    socket.on('activity:set', ({ game }: { game?: string | null }) => {
      const normalized = typeof game === 'string' ? game.trim().slice(0, 60) : '';
      if (normalized) setActivity(userId, normalized, socket.id);
      else clearActivity(userId, socket.id);
      io.emit('activity:update', { userId, game: normalized || null });
    });

    // Subscribe/unsubscribe to live engagement counts for a specific post.
    socket.on('post:subscribe', ({ postId }: { postId: string }) => {
      if (typeof postId === 'string') socket.join(`post:${postId}`);
    });
    socket.on('post:unsubscribe', ({ postId }: { postId: string }) => {
      if (typeof postId === 'string') socket.leave(`post:${postId}`);
    });

    // Join / leave a community chat room for live group messages.
    socket.on('community:join', async ({ communityId }: { communityId: string }) => {
      if (typeof communityId !== 'string') return;
      const membership = await db.communityMember
        .findUnique({
          where: { communityId_userId: { communityId, userId } },
          select: { userId: true },
        })
        .catch(() => null);
      if (!membership) return;
      joinedCommunities.add(communityId);
      socket.join(`community:${communityId}`);
    });
    socket.on('community:leave', ({ communityId }: { communityId: string }) => {
      if (typeof communityId === 'string') {
        joinedCommunities.delete(communityId);
        socket.leave(`community:${communityId}`);
      }
    });
    // Typing indicator inside a community chat.
    // The typer's identity is resolved server-side from the authenticated
    // socket, never from client input, so the label always names the person
    // who is actually typing (not the viewer).
    socket.on('community:typing', async ({ communityId }: { communityId: string }) => {
      if (typeof communityId === 'string' && joinedCommunities.has(communityId)) {
        const who = await typerIdentity(userId);
        socket.to(`community:${communityId}`).emit('community:typing', { communityId, userId, ...who });
      }
    });

    // Typing indicator within a DM conversation.
    socket.on('dm:typing', async ({ toUserId }: { toUserId: string }) => {
      if (typeof toUserId === 'string' && (await canDirectlyContact(userId, toUserId))) {
        const who = await typerIdentity(userId);
        io.to(userRoom(toUserId)).emit('dm:typing', { fromUserId: userId, ...who });
      }
    });
    socket.on(
      'dm:recording',
      async ({ toUserId, recording, kind }: { toUserId: string; recording: boolean; kind: 'audio' | 'video' }) => {
        if (
          typeof toUserId === 'string' &&
          typeof recording === 'boolean' &&
          (kind === 'audio' || kind === 'video') &&
          (await canDirectlyContact(userId, toUserId))
        ) {
          io.to(userRoom(toUserId)).emit('dm:recording', {
            fromUserId: userId,
            recording,
            kind,
          });
        }
      },
    );

    // ───────── 1:1 WebRTC calls: relay signalling between the two peers ─────────
    // The server never sees media; it only forwards SDP offers/answers and ICE
    // candidates between the caller and callee, tagging each with the sender id.
    const relayCall =
      (event: string) =>
      async (payload: { toUserId?: string } & Record<string, unknown>) => {
        const { toUserId, ...rest } = payload || {};
        if (typeof toUserId === 'string' && (await canDirectlyContact(userId, toUserId))) {
          io.to(userRoom(toUserId)).emit(event, { fromUserId: userId, ...rest });
        }
      };

    socket.on('call:invite', async ({ toUserId, callType }: { toUserId: string; callType: string }) => {
      if (typeof toUserId !== 'string' || !(await canDirectlyContact(userId, toUserId))) {
        if (typeof toUserId === 'string') {
          socket.emit('call:rejected', { fromUserId: toUserId, reason: 'unavailable' });
        }
        return;
      }
      if (!(await canUserCall(toUserId, userId))) {
        socket.emit('call:rejected', { fromUserId: toUserId, reason: 'privacy' });
        return;
      }
      const caller = await db.user.findUnique({
        where: { id: userId },
        select: { id: true, username: true, displayName: true, avatarUrl: true, verified: true },
      });
      if (!caller) {
        socket.emit('call:rejected', { fromUserId: toUserId, reason: 'unavailable' });
        return;
      }
      io.to(userRoom(toUserId)).emit('call:incoming', {
        fromUserId: userId,
        caller,
        callType: callType === 'video' ? 'video' : 'audio',
      });
    });

    socket.on('call:accept', (payload: { toUserId?: string } & Record<string, unknown>) => {
      relayCall('call:accepted')(payload);
      const { toUserId } = payload || {};
      if (typeof toUserId === 'string') {
        socket.to(userRoom(userId)).emit('call:answered-elsewhere', { fromUserId: toUserId });
      }
    });
    socket.on('call:reject', (payload: { toUserId?: string } & Record<string, unknown>) => {
      relayCall('call:rejected')(payload);
      const { toUserId } = payload || {};
      if (typeof toUserId === 'string') {
        socket.to(userRoom(userId)).emit('call:canceled', { fromUserId: toUserId });
      }
    });
    socket.on('call:cancel', relayCall('call:canceled'));
    socket.on('call:end', relayCall('call:ended'));
    socket.on('call:busy', relayCall('call:busy'));
    // Carries { toUserId, data } where data is an SDP description or ICE candidate.
    socket.on('call:signal', relayCall('call:signal'));

    // Mark a conversation as read; notifies the other participant.
    socket.on('dm:read', async ({ conversationId }: { conversationId: string }) => {
      if (typeof conversationId !== 'string') return;
      try {
        const otherId = await markConversationRead(conversationId, userId);
        if (otherId) {
          io.to(userRoom(otherId)).emit('dm:read', { conversationId, readerId: userId });
        }
      } catch {
        // ignore invalid conversation
      }
    });

    socket.on('disconnect', async () => {
      if (clearActivity(userId, socket.id)) {
        io.emit('activity:update', { userId, game: null });
      }
      // Presence: on the user's last disconnect, persist "last seen" and
      // broadcast that they went offline.
      if (removeConnection(userId)) {
        const lastSeenAt = new Date();
        await db.user.update({ where: { id: userId }, data: { lastSeenAt } }).catch(() => {});
        io.emit('presence:update', { userId, online: false, lastSeenAt });
      }
    });
  });

  setIO(io);
  return io;
}
