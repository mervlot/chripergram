// Regression: ranked feeds must still show older posts when no recent ones exist.
// Run after `npm run build`: node scripts/test-feed-algorithm.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chirpergram-feed-'));
process.env.SQLITE_PATH = path.join(tmp, 'test.db');

const { db } = await import('../dist/config/db.js');
const { getExploreFeed, getForYouFeed } = await import('../dist/services/feed.service.js');

const ago = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
const alice = await db.user.create({
  data: { email: 'alice@example.invalid', username: 'alice', displayName: 'Alice' },
});
const bob = await db.user.create({
  data: { email: 'bob@example.invalid', username: 'bob', displayName: 'Bob' },
});
await db.follow.create({ data: { followerId: bob.id, followingId: alice.id } });

const old = await db.post.create({
  data: { authorId: alice.id, content: 'Older post', createdAt: ago(40) },
});
const mid = await db.post.create({
  data: { authorId: alice.id, content: 'Medium post', createdAt: ago(20) },
});
const fresh = await db.post.create({
  data: { authorId: bob.id, content: 'Fresh post', createdAt: ago(1) },
});
await db.post.create({
  data: { authorId: alice.id, content: 'A reply', parentId: old.id, createdAt: ago(1) },
});
const community = await db.community.create({
  data: { slug: 'private', name: 'private', description: 'test', ownerId: alice.id, isPrivate: true },
});
await db.post.create({
  data: { authorId: alice.id, content: 'Community post', communityId: community.id, createdAt: ago(1) },
});

const forYou = await getForYouFeed(bob.id, 0);
const explore = await getExploreFeed(bob.id, 0);
const ids = (r) => r.items.map((p) => p.id).sort();
const expected = [old.id, mid.id, fresh.id].sort();

assert.deepEqual(ids(forYou), expected, 'For you must include posts older than 14 days');
assert.deepEqual(ids(explore), expected, 'Explore must include posts older than 7 days');
assert.equal(explore.items[0].content, 'Fresh post', 'Explore still ranks the freshest post first');
assert.equal(forYou.items.at(-1).content, 'Fresh post', 'your own post stays below followed authors');

fs.rmSync(tmp, { recursive: true, force: true });
console.log('feed algorithm tests passed');
