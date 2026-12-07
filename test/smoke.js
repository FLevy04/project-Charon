/**
 * Smoke test — memvalidasi logika inti Bank tanpa server HTTP.
 * Jalankan: npm test  (atau: node test/smoke.js)
 */
const assert = require('assert');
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
function t(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✅ ${name}`);
  } catch (e) {
    console.error(`  ❌ ${name} — ${e.message}`);
    process.exitCode = 1;
  }
}

db.exec('DELETE FROM points_log; DELETE FROM users;');

console.log('\n== Quartia Points — Smoke Test ==\n');

t('addPoints: tambah 100 (firstword)', () => {
  const r = addPoints({ username: 'budi', amount: 100, reason: 'firstword' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.balance, 100);
});

t('addPoints: user lain +50', () => {
  addPoints({ username: 'ani', amount: 50, reason: 'presentviewer' });
  assert.strictEqual(getBalance('ani').balance, 50);
});

t('addPoints: amount <= 0 ditolak', () => {
  const r = addPoints({ username: 'budi', amount: 0, reason: 'x' });
  assert.strictEqual(r.ok, false);
});

t('getBalance: user yang belum ada otomatis dibuat (0)', () => {
  assert.strictEqual(getBalance('orangbaru').balance, 0);
});

t('spend: cukup — potong atomik', () => {
  const r = spendPoints({ username: 'budi', amount: 30, reason: 'redeem' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.balance, 70);
});

t('spend: tidak cukup — 402 insufficient, saldo tidak berubah', () => {
  const before = getBalance('budi').balance;
  const r = spendPoints({ username: 'budi', amount: 999999, reason: 'redeem' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'insufficient');
  assert.strictEqual(getBalance('budi').balance, before);
});

t('spend: amount 0 — tidak ada perubahan', () => {
  const before = getBalance('budi').balance;
  const r = spendPoints({ username: 'budi', amount: 0, reason: 'redeem' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(getBalance('budi').balance, before);
});

t('transfer: gift berhasil', () => {
  const r = transferPoints({ fromUsername: 'budi', toUsername: 'ani', amount: 20 });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(getBalance('budi').balance, 50);
  assert.strictEqual(getBalance('ani').balance, 70);
});

t('transfer: gift ke diri sendiri ditolak', () => {
  const r = transferPoints({ fromUsername: 'ani', toUsername: 'ani', amount: 5 });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'cannot-gift-self');
});

t('transfer: saldo sumber tidak cukup', () => {
  const r = transferPoints({ fromUsername: 'budi', toUsername: 'ani', amount: 999999 });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'insufficient');
});

t('leaderboard: urut menurun', () => {
  const rows = leaderboard(10);
  const balances = rows.map(r => r.balance);
  const sorted = [...balances].sort((a, b) => b - a);
  assert.deepStrictEqual(balances, sorted);
});

t('getLog: riwayat tercatat (delta positif/negatif)', () => {
  const log = getLog('budi', 100);
  assert.ok(log.length >= 3, `expected >=3 entries, got ${log.length}`);
  assert.ok(log.some(e => e.reason === 'redeem'));
  assert.ok(log.some(e => e.reason === 'firstword'));
});

t('checkPoints: cek + decay (aktivasi basi saat !points)', () => {
  const prev = process.env.DECAY_FORCE_LOSE;
  process.env.DECAY_FORCE_LOSE = '5';
  addPoints({ username: 'cekuser', amount: 50, reason: 'test' });
  const r = checkPoints('cekuser');
  assert.strictEqual(r.balance, 45);
  assert.strictEqual(r.decay.lost, 5);
  if (prev === undefined) delete process.env.DECAY_FORCE_LOSE;
  else process.env.DECAY_FORCE_LOSE = prev;
});

t('gacha: minimal bet 100', () => {
  addPoints({ username: 'gacha1', amount: 5000, reason: 'test' });
  const r = gacha('gacha1', 50);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'min-bet');
});

t('gacha: saldo kurang -> 402 insufficient', () => {
  addPoints({ username: 'gacha2', amount: 500, reason: 'test' });
  const r = gacha('gacha2', 9999);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'insufficient');
});

t('gacha: berhasil, saldo berubah & tercatat', () => {
  addPoints({ username: 'gacha3', amount: 10000, reason: 'test' });
  const before = getBalance('gacha3').balance;
  const r = gacha('gacha3', 1000);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.bet, 1000);
  assert.ok(typeof r.won === 'number');
  assert.strictEqual(r.balance, before + r.won);
  const log = getLog('gacha3', 50);
  assert.ok(log.some(e => e.reason === 'gacha'));
});

t('gacha: konfigurasi tier ada', () => {
  const configs = db.prepare('SELECT tier FROM gacha_config').all();
  assert.ok(configs.length >= 4, 'harus ada minimal 4 tier');
  const labels = configs.map(c => c.tier);
  assert.ok(labels.includes('hangus'));
  assert.ok(labels.includes('jackpot'));
});

t('applyDecay: DECAY_FORCE_LOSE deterministik', () => {
  const prev = process.env.DECAY_FORCE_LOSE;
  process.env.DECAY_FORCE_LOSE = '10';
  addPoints({ username: 'cekdecay', amount: 50, reason: 'test' });
  const r = spendPoints({ username: 'cekdecay', amount: 5, reason: 'redeem' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.balance, 35);
  assert.strictEqual(r.decay.lost, 10);
  if (prev === undefined) delete process.env.DECAY_FORCE_LOSE;
  else process.env.DECAY_FORCE_LOSE = prev;
});

console.log(`\n== Selesai: ${passed} tes lulus ==\n`);
