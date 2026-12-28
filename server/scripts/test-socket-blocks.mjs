import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'social-socket-blocks-'));
process.env.SQLITE_PATH = path.join(tempDir, 'socket-blocks.db');
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-not-for-production';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-not-for-production';

const require = createRequire(import.meta.url);
const { io: ioClient } = require('../../client/node_modules/socket.io-client');
const { createApp } = require('../dist/app.js');
const { initSockets } = require('../dist/sockets/index.js');
const { signAccessToken } = require('../dist/utils/jwt.js');
const { db, sqlite } = require('../dist/config/db.js');

let httpServer;
let io;
let blockedClient;
let victimClient;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  const [aliceId, bobId] = [randomUUID(), randomUUID()];
  const [aliceEmail, bobEmail] = ['alice@example.invalid', 'bob@example.invalid'];
  for (const [id, email, username] of [
    [aliceId, aliceEmail, 'alice_block'],
    [bobId, bobEmail, 'bob_block'],
  ]) {
    await db.user.create({
      data: { id, email, username, displayName: username, emailVerified: true },
    });
  }
  const [userAId, userBId] = aliceId < bobId ? [aliceId, bobId] : [bobId, aliceId];
  const conversation = await db.conversation.create({
    data: { id: randomUUID(), userAId, userBId },
  });
  await db.block.create({ data: { blockerId: aliceId, blockedId: bobId } });

  httpServer = http.createServer(createApp());
  io = initSockets(httpServer);
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();

  victimClient = await connect(port, signAccessToken(aliceId, aliceEmail));
  blockedClient = await connect(port, signAccessToken(bobId, bobEmail));

  const received = [];
  for (const event of ['dm:typing', 'dm:recording', 'call:invite', 'call:signal']) {
    victimClient.on(event, (payload) => received.push({ event, payload }));
  }

  blockedClient.emit('dm:typing', { toUserId: aliceId });
  blockedClient.emit('dm:recording', { toUserId: aliceId, recording: true, kind: 'audio' });
  blockedClient.emit('call:invite', { toUserId: aliceId, callType: 'audio' });
  blockedClient.emit('call:signal', { toUserId: aliceId, data: { type: 'offer' } });
  await wait(300);

  assert.equal(
    received.length,
    0,
    `blocked user must not reach the blocker via sockets, got: ${received.map((r) => r.event).join(', ')}`,
  );

  // Same events must still work once the block is removed.
  await db.block.deleteMany({ where: { blockerId: aliceId, blockedId: bobId } });
  blockedClient.emit('dm:typing', { toUserId: aliceId });
  await wait(200);
  assert.equal(received.length, 1, 'unblocked conversation should still deliver typing events');
  assert.equal(received[0].event, 'dm:typing');

  assert.ok(conversation.id);
  console.log('Socket block enforcement checks passed.');
} finally {
  blockedClient?.disconnect();
  victimClient?.disconnect();
  io?.close?.();
  if (httpServer?.listening) await new Promise((resolve) => httpServer.close(resolve));
  sqlite?.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
