import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'social-call-privacy-'));
process.env.SQLITE_PATH = path.join(tempDir, 'call-privacy.db');
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-not-for-production';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-not-for-production';

const require = createRequire(import.meta.url);
const { io: ioClient } = require('../../client/node_modules/socket.io-client');
const { createApp } = require('../dist/app.js');
const { initSockets } = require('../dist/sockets/index.js');
const { signAccessToken } = require('../dist/utils/jwt.js');
const { db, sqlite } = require('../dist/config/db.js');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let httpServer;
let io;
const clients = [];

function connect(port, token) {
  return new Promise((resolve, reject) => {
    const client = ioClient(`http://127.0.0.1:${port}`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });
}

try {
  const calleeId = randomUUID();
  const callerId = randomUUID();
  const strangerId = randomUUID();
  const users = [
    [calleeId, 'callee_privacy', 'Callee'],
    [callerId, 'caller_privacy', 'Caller'],
    [strangerId, 'stranger_privacy', 'Stranger'],
  ];
  for (const [id, username, displayName] of users) {
    await db.user.create({
      data: {
        id,
        email: `${username}@example.invalid`,
        username,
        displayName,
        emailVerified: true,
      },
    });
  }

  // Calls require an existing conversation.
  for (const otherId of [callerId, strangerId]) {
    const [userAId, userBId] = calleeId < otherId ? [calleeId, otherId] : [otherId, calleeId];
    await db.conversation.create({ data: { id: randomUUID(), userAId, userBId } });
  }

  httpServer = http.createServer(createApp());
  io = initSockets(httpServer);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();

  const calleeClient = await connect(port, signAccessToken(calleeId, 'callee_privacy@example.invalid'));
  const callerClient = await connect(port, signAccessToken(callerId, 'caller_privacy@example.invalid'));
  const strangerClient = await connect(port, signAccessToken(strangerId, 'stranger_privacy@example.invalid'));
  clients.push(calleeClient, callerClient, strangerClient);

  const incoming = [];
  const rejected = [];
  calleeClient.on('call:incoming', (payload) => incoming.push(payload));
  callerClient.on('call:rejected', (payload) => rejected.push(payload));
  strangerClient.on('call:rejected', (payload) => rejected.push(payload));

  async function setPrivacy(value) {
    await db.user.update({ where: { id: calleeId }, data: { callPrivacy: value } });
  }

  async function attempt(caller, expectAllowed, label) {
    incoming.length = 0;
    rejected.length = 0;
    caller.emit('call:invite', { toUserId: calleeId, callType: 'audio' });
    await wait(120);
    assert.equal(
      incoming.length > 0,
      expectAllowed,
      `${label}: expected incoming=${expectAllowed}, got incoming=${incoming.length}, rejected=${JSON.stringify(rejected)}`,
    );
    if (!expectAllowed) {
      assert.equal(rejected.length, 1, `${label}: caller should be told the call was rejected`);
      assert.equal(rejected[0].reason, 'privacy', `${label}: rejection reason should identify privacy`);
    }
  }

  await setPrivacy('everyone');
  await attempt(callerClient, true, 'everyone allows any conversation participant');

  await setPrivacy('nobody');
  await attempt(callerClient, false, 'nobody rejects all callers');
  await attempt(strangerClient, false, 'nobody rejects every conversation participant');

  await setPrivacy('following');
  await db.follow.create({ data: { followerId: calleeId, followingId: callerId } });
  await attempt(callerClient, true, 'following allows someone the callee follows');
  await attempt(strangerClient, false, 'following rejects someone the callee does not follow');
  await db.follow.deleteMany({ where: { followerId: calleeId, followingId: callerId } });

  await setPrivacy('followers');
  await db.follow.create({ data: { followerId: callerId, followingId: calleeId } });
  await attempt(callerClient, true, 'followers allows someone who follows the callee');
  await attempt(strangerClient, false, 'followers rejects someone who does not follow the callee');

  await setPrivacy('friends');
  await attempt(callerClient, false, 'friends rejects a one-way follower');
  await db.follow.create({ data: { followerId: calleeId, followingId: callerId } });
  await attempt(callerClient, true, 'friends allows a mutual follow');
  await attempt(strangerClient, false, 'friends rejects a non-friend');

  const stored = await db.user.findUnique({ where: { id: calleeId }, select: { callPrivacy: true } });
  assert.equal(stored.callPrivacy, 'friends');

  console.log('Call privacy enforcement checks passed.');
} finally {
  for (const client of clients) client.disconnect();
  io?.close?.();
  if (httpServer?.listening) await new Promise((resolve) => httpServer.close(resolve));
  sqlite?.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
