require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express = require('express');
const { addPoints, spendPoints, transferPoints, getBalance, checkPoints, gacha, leaderboard, getLog } = require('./db');
const { requireSecret } = require('./security');

const app = express();
app.use(express.json());

const PORT = parseInt(process.env.PORT || 4440, 10);

// ---- Endpoints ----

// Health check
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'quartia-points', time: new Date().toISOString() });
});

// Tambah poin
app.post('/api/credit', requireSecret, (req, res) => {
  const { username, amount, reason, note, platform_id } = req.body || {};
  if (!username || typeof amount !== 'number') {
    return res.status(400).json({ ok: false, error: 'username & amount (number) wajib' });
  }
  const result = addPoints({ username, amount, reason: reason || 'manual', note, platform_id });
  if (!result.ok) return res.status(400).json(result);
  res.json(result);
});

// Baca saldo
app.get('/api/balance/:username', requireSecret, (req, res) => {
  res.json({ ok: true, ...getBalance(req.params.username) });
});

// Cek saldo + decay
app.get('/api/check/:username', requireSecret, (req, res) => {
  res.json({ ok: true, ...checkPoints(req.params.username) });
});

// Potong poin atomik (redeem)
app.post('/api/spend', requireSecret, (req, res) => {
  const { username, amount, reason, note, platform_id } = req.body || {};
  if (!username || typeof amount !== 'number') {
    return res.status(400).json({ ok: false, error: 'username & amount (number) wajib' });
  }
  const result = spendPoints({ username, amount, reason: reason || 'redeem', note, platform_id });
  if (!result.ok && result.error === 'insufficient') return res.status(402).json(result);
  if (!result.ok) return res.status(400).json(result);
  res.json(result);
});

// Transfer antar user (gift)
app.post('/api/transfer', requireSecret, (req, res) => {
  const { from, to, amount, note } = req.body || {};
  if (!from || !to || typeof amount !== 'number') {
    return res.status(400).json({ ok: false, error: 'from, to, amount (number) wajib' });
  }
  const result = transferPoints({ fromUsername: from, toUsername: to, amount, note });
  if (!result.ok && result.error === 'insufficient') return res.status(402).json(result);
  if (!result.ok) return res.status(400).json(result);
  res.json(result);
});

// Gacha
app.post('/api/gacha', requireSecret, (req, res) => {
  const { username, bet } = req.body || {};
  if (!username || typeof bet !== 'number') {
    return res.status(400).json({ ok: false, error: 'username & bet (number) wajib' });
  }
  const result = gacha(username, bet);
  if (!result.ok && result.error === 'insufficient') return res.status(402).json(result);
  if (!result.ok && result.error === 'min-bet') return res.status(400).json(result);
  if (!result.ok) return res.status(400).json(result);
  res.json(result);
});

// Leaderboard
app.get('/api/leaderboard', requireSecret, (req, res) => {
  const { limit, offset } = req.query;
  res.json({ ok: true, users: leaderboard(limit, offset) });
});

// Riwayat transaksi
app.get('/api/log/:username', requireSecret, (req, res) => {
  const { limit } = req.query;
  res.json({ ok: true, entries: getLog(req.params.username, limit) });
});

app.use((req, res) => res.status(404).json({ ok: false, error: 'not-found' }));

app.listen(PORT, () => {
  console.log(`[Quartia Points] Bank berjalan di http://localhost:${PORT}`);
  console.log(`[Quartia Points] DB: ${process.env.DB_PATH || 'data/quartia.db'}`);
});
