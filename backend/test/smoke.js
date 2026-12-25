/**
 * Smoke test — validates the core ledger logic without starting the HTTP server.
 * Run with: npm test  (or: node test/smoke.js)
 */
const assert = require('assert');
const os = require('os');
const path = require('path');

// Use an isolated temporary database so tests never touch real user data.
process.env.DB_PATH = path.join(os.tmpdir(), `charon-smoke-${process.pid}.db`);

const {
  db,
  addPoints,
  spendPoints,
  transferPoints,
  getBalance,
  checkPoints,
  gacha,
  leaderboard,
  getLog,
} = require('../src/db');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name} — ${err.message}`);
    process.exitCode = 1;
  }
}

db.exec('DELETE FROM points_log; DELETE FROM users;');

console.log('\n== project-Charon / Charon Bank — Smoke Test ==\n');

test('addPoints: credit 100 points (firstword)', () => {
  const r = addPoints({ username: 'alice', amount: 100, reason: 'firstword' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.balance, 100);
});

test('addPoints: credit another user with 50 points', () => {
  addPoints({ username: 'bob', amount: 50, reason: 'presentviewer' });
  assert.strictEqual(getBalance('bob').balance, 50);
});

test('addPoints: amount <= 0 is rejected', () => {
  const r = addPoints({ username: 'alice', amount: 0, reason: 'test' });
  assert.strictEqual(r.ok, false);
});

test('getBalance: creates an unknown user with a zero balance', () => {
  assert.strictEqual(getBalance('newcomer').balance, 0);
});

test('spend: succeeds and deducts atomically', () => {
  const r = spendPoints({ username: 'alice', amount: 30, reason: 'redeem' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.balance, 70);
});

test('spend: insufficient balance (402-style) leaves balance untouched', () => {
  const before = getBalance('alice').balance;
  const r = spendPoints({ username: 'alice', amount: 999999, reason: 'redeem' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'insufficient');
  assert.strictEqual(getBalance('alice').balance, before);
});

test('spend: amount 0 makes no changes', () => {
  const before = getBalance('alice').balance;
  const r = spendPoints({ username: 'alice', amount: 0, reason: 'redeem' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(getBalance('alice').balance, before);
});

test('transfer: gift succeeds', () => {
  const r = transferPoints({ fromUsername: 'alice', toUsername: 'bob', amount: 20 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(getBalance('alice').balance, 50);
  assert.strictEqual(getBalance('bob').balance, 70);
});

test('transfer: gifting to yourself is rejected', () => {
  const r = transferPoints({ fromUsername: 'bob', toUsername: 'bob', amount: 5 });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'cannot-gift-self');
});

test('transfer: sender has insufficient points', () => {
  const r = transferPoints({ fromUsername: 'alice', toUsername: 'bob', amount: 999999 });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'insufficient');
});

test('leaderboard: sorted descending by balance', () => {
  const rows = leaderboard(10);
  const balances = rows.map((r) => r.balance);
  assert.deepStrictEqual(balances, [...balances].sort((a, b) => b - a));
});

test('getLog: records both positive and negative deltas', () => {
  const log = getLog('alice', 100);
  assert.ok(log.length >= 3, `expected >= 3 entries, got ${log.length}`);
  assert.ok(log.some((e) => e.reason === 'redeem'));
  assert.ok(log.some((e) => e.reason === 'firstword'));
});

test('checkPoints: applies decay when checking a balance', () => {
  const prev = process.env.DECAY_FORCE_LOSE;
  process.env.DECAY_FORCE_LOSE = '5';
  addPoints({ username: 'checkuser', amount: 50, reason: 'test' });
  const r = checkPoints('checkuser');
  assert.strictEqual(r.balance, 45);
  assert.strictEqual(r.decay.lost, 5);
  if (prev === undefined) delete process.env.DECAY_FORCE_LOSE;
  else process.env.DECAY_FORCE_LOSE = prev;
});

test('gacha: minimum bet is 100 points', () => {
  addPoints({ username: 'gacha1', amount: 5000, reason: 'test' });
  const r = gacha('gacha1', 50);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'min-bet');
});

test('gacha: insufficient balance', () => {
  addPoints({ username: 'gacha2', amount: 500, reason: 'test' });
  const r = gacha('gacha2', 9999);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'insufficient');
});

test('gacha: succeeds, updates balance, and writes a log entry', () => {
  addPoints({ username: 'gacha3', amount: 10000, reason: 'test' });
  const before = getBalance('gacha3').balance;
  const r = gacha('gacha3', 1000);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.bet, 1000);
  assert.strictEqual(typeof r.won, 'number');
  assert.strictEqual(r.balance, before + r.won);
  assert.ok(getLog('gacha3', 50).some((e) => e.reason === 'gacha'));
});

test('gacha_config: default tiers are seeded', () => {
  const tiers = db.prepare('SELECT tier FROM gacha_config').all();
  assert.ok(tiers.length >= 4, 'expected at least 4 tiers');
  const names = tiers.map((t) => t.tier);
  assert.ok(names.includes('burned'));
  assert.ok(names.includes('jackpot'));
});

test('applyDecay: DECAY_FORCE_LOSE is deterministic', () => {
  const prev = process.env.DECAY_FORCE_LOSE;
  process.env.DECAY_FORCE_LOSE = '10';
  addPoints({ username: 'decayuser', amount: 50, reason: 'test' });
  const r = spendPoints({ username: 'decayuser', amount: 5, reason: 'redeem' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.balance, 35);
  assert.strictEqual(r.decay.lost, 10);
  if (prev === undefined) delete process.env.DECAY_FORCE_LOSE;
  else process.env.DECAY_FORCE_LOSE = prev;
});

db.close();
console.log(`\n== Done: ${passed} tests passed ==\n`);
