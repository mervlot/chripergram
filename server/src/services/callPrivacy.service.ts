import { db } from '../config/db';

export const CALL_PRIVACY_OPTIONS = ['everyone', 'friends', 'following', 'followers', 'nobody'] as const;
export type CallPrivacy = (typeof CALL_PRIVACY_OPTIONS)[number];

export function normalizeCallPrivacy(value: unknown): CallPrivacy {
  return typeof value === 'string' && (CALL_PRIVACY_OPTIONS as readonly string[]).includes(value)
    ? (value as CallPrivacy)
    : 'everyone';
}

// Whether `callerId` is allowed to ring `calleeId` according to the callee's
// call-privacy setting. Block/conversation checks are enforced separately.
export async function canUserCall(calleeId: string, callerId: string): Promise<boolean> {
  if (!calleeId || !callerId || calleeId === callerId) return false;

  const callee = await db.user
    .findUnique({ where: { id: calleeId }, select: { callPrivacy: true } })
    .catch(() => null);
  if (!callee) return false;

  const policy = normalizeCallPrivacy(callee.callPrivacy);
  if (policy === 'everyone') return true;
  if (policy === 'nobody') return false;

  if (policy === 'friends') {
    const [calleeFollowsCaller, callerFollowsCallee] = await Promise.all([
      db.follow.findUnique({
        where: { followerId_followingId: { followerId: calleeId, followingId: callerId } },
        select: { followerId: true },
      }),
      db.follow.findUnique({
        where: { followerId_followingId: { followerId: callerId, followingId: calleeId } },
        select: { followerId: true },
      }),
    ]);
    return Boolean(calleeFollowsCaller && callerFollowsCallee);
  }

  if (policy === 'following') {
    const row = await db.follow.findUnique({
      where: { followerId_followingId: { followerId: calleeId, followingId: callerId } },
      select: { followerId: true },
    });
    return Boolean(row);
  }

  // policy === 'followers'
  const row = await db.follow.findUnique({
    where: { followerId_followingId: { followerId: callerId, followingId: calleeId } },
    select: { followerId: true },
  });
  return Boolean(row);
}
