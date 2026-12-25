/**
 * HTTP API test — exercises authentication and every endpoint against a live app.
 * Run with: npm test  (or: node test/api.test.js)
 */
const assert = require('assert');
const os = require('os');
const path = require('path');

process.env.DB_PATH = path.join(os.tmpdir(), `charon-api-${process.pid}.db`);
process.env.API_SECRET = 'charon-test-secret';

const { createApp } = require('../src/app');
const { db } = require('../src/db');

const API_KEY = 'charon-test-secret';

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name} — ${err.message}`);
    process.exitCode = 1;
  }
}

async function run() {
  db.exec('DELETE FROM points_log; DELETE FROM users;');

  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = (method, url, body, apiKey = API_KEY) => fetch(`${base}${url}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(apiKey ? { 'X-API-Key': apiKey } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  console.log('\n== project-Charon / Charon Bank — HTTP API Test ==\n');

  await test('GET /health is public and identifies the service', async () => {
    const res = await request('GET', '/health', undefined, null);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.service, 'project-charon');
  });

  await test('GET /api/leaderboard without API key returns 401 JSON', async () => {
    const res = await request('GET', '/api/leaderboard', undefined, null);
    assert.strictEqual(res.status, 401);
    const data = await res.json();
    assert.strictEqual(data.ok, false);
  });

  await test('POST /api/credit validates input', async () => {
    const res = await request('POST', '/api/credit', { username: 'alice', amount: '100' });
    assert.strictEqual(res.status, 400);
  });

  await test('POST /api/credit credits points', async () => {
    const res = await request('POST', '/api/credit', { username: 'alice', amount: 200, reason: 'firstword' });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.balance, 200);
  });

  await test('GET /api/balance/:username reads without decay', async () => {
    process.env.DECAY_FORCE_LOSE = '10';
    const res = await request('GET', '/api/balance/alice');
    assert.strictEqual(res.status, 200);
    assert.strictEqual((await res.json()).balance, 200);
  });

  await test('GET /api/check/:username applies decay', async () => {
    const res = await request('GET', '/api/check/alice');
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.balance, 190);
    assert.strictEqual(data.decay.lost, 10);
    delete process.env.DECAY_FORCE_LOSE;
  });

  await test('POST /api/spend deducts atomically and returns 402 when short', async () => {
    const ok = await request('POST', '/api/spend', { username: 'alice', amount: 40, reason: 'redeem' });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual((await ok.json()).balance, 150);

    const short = await request('POST', '/api/spend', { username: 'alice', amount: 9999 });
    assert.strictEqual(short.status, 402);
    assert.strictEqual((await short.json()).error, 'insufficient');
  });

  await test('POST /api/transfer gifts points between users', async () => {
    const res = await request('POST', '/api/transfer', { from: 'alice', to: 'bob', amount: 50 });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.from.balance, 100);
    assert.strictEqual(data.to.balance, 50);
  });

  await test('POST /api/gacha enforces min bet and pays out', async () => {
    const min = await request('POST', '/api/gacha', { username: 'bob', bet: 50 });
    assert.strictEqual(min.status, 400);
    assert.strictEqual((await min.json()).error, 'min-bet');

    const topUp = await request('POST', '/api/credit', { username: 'bob', amount: 200 });
    assert.strictEqual(topUp.status, 200);
    const before = (await topUp.json()).balance;

    const res = await request('POST', '/api/gacha', { username: 'bob', bet: 100 });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.bet, 100);
    assert.strictEqual(data.balance, before + data.won);
  });

  await test('GET /api/leaderboard and /api/log/:username return data', async () => {
    const board = await request('GET', '/api/leaderboard?limit=10&offset=0');
    assert.strictEqual(board.status, 200);
    assert.ok((await board.json()).users.length >= 2);

    const log = await request('GET', '/api/log/alice?limit=50');
    assert.strictEqual(log.status, 200);
    assert.ok((await log.json()).entries.length >= 4);
  });

  await test('unknown route returns 404 JSON', async () => {
    const res = await request('GET', '/api/does-not-exist');
    assert.strictEqual(res.status, 404);
    assert.strictEqual((await res.json()).error, 'not-found');
  });

  await new Promise((resolve) => server.close(resolve));
  db.close();
  console.log(`\n== Done: ${passed} tests passed ==\n`);
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
