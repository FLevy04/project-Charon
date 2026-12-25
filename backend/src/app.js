const express = require('express');
const config = require('./config');
const {
  addPoints,
  spendPoints,
  transferPoints,
  getBalance,
  checkPoints,
  gacha,
  leaderboard,
  getLog,
} = require('./db');
const { requireSecret } = require('./security');

const hasUsername = (value) => typeof value === 'string' && value.trim().length > 0;
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const invalidRequest = (res, message) => res.status(400).json({ ok: false, error: message });
const insufficient = (res, result) => res.status(402).json(result);

/**
 * Build the Express application.
 * Kept separate from server startup so tests can mount it on any port.
 */
function createApp() {
  const app = express();
  app.use(express.json());

  // Health check (public) — useful for load balancers and monitoring.
  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: config.serviceName, time: new Date().toISOString() });
  });

  // Every API endpoint requires the shared secret when API_SECRET is configured.
  app.use('/api', requireSecret);

  /** POST /api/credit — add points to a user. */
  app.post('/api/credit', (req, res) => {
    const { username, amount, reason, note, platform_id } = req.body || {};
    if (!hasUsername(username) || !isNumber(amount)) {
      return invalidRequest(res, 'username (string) and amount (number) are required');
    }
    const result = addPoints({ username, amount, reason: reason || 'manual', note, platform_id });
    if (!result.ok) return res.status(400).json(result);
    return res.json(result);
  });

  /** GET /api/balance/:username — read balance without applying decay. */
  app.get('/api/balance/:username', (req, res) => {
    res.json({ ok: true, ...getBalance(req.params.username) });
  });

  /** GET /api/check/:username — read balance and apply decay. */
  app.get('/api/check/:username', (req, res) => {
    res.json({ ok: true, ...checkPoints(req.params.username) });
  });

  /** POST /api/spend — atomically deduct points (redeem). */
  app.post('/api/spend', (req, res) => {
    const { username, amount, reason, note, platform_id } = req.body || {};
    if (!hasUsername(username) || !isNumber(amount)) {
      return invalidRequest(res, 'username (string) and amount (number) are required');
    }
    const result = spendPoints({ username, amount, reason: reason || 'redeem', note, platform_id });
    if (!result.ok && result.error === 'insufficient') return insufficient(res, result);
    if (!result.ok) return res.status(400).json(result);
    return res.json(result);
  });

  /** POST /api/transfer — gift points from one user to another. */
  app.post('/api/transfer', (req, res) => {
    const { from, to, amount, note } = req.body || {};
    if (!hasUsername(from) || !hasUsername(to) || !isNumber(amount)) {
      return invalidRequest(res, 'from (string), to (string), and amount (number) are required');
    }
    const result = transferPoints({ fromUsername: from, toUsername: to, amount, note });
    if (!result.ok && result.error === 'insufficient') return insufficient(res, result);
    if (!result.ok) return res.status(400).json(result);
    return res.json(result);
  });

  /** POST /api/gacha — play the bank-side multiplier game. */
  app.post('/api/gacha', (req, res) => {
    const { username, bet } = req.body || {};
    if (!hasUsername(username) || !isNumber(bet)) {
      return invalidRequest(res, 'username (string) and bet (number) are required');
    }
    const result = gacha(username, bet);
    if (!result.ok && result.error === 'insufficient') return insufficient(res, result);
    if (!result.ok) return res.status(400).json(result);
    return res.json(result);
  });

  /** GET /api/leaderboard?limit=10&offset=0 — top balances. */
  app.get('/api/leaderboard', (req, res) => {
    const { limit, offset } = req.query;
    res.json({ ok: true, users: leaderboard(limit, offset) });
  });

  /** GET /api/log/:username?limit=50 — transaction history. */
  app.get('/api/log/:username', (req, res) => {
    const { limit } = req.query;
    res.json({ ok: true, entries: getLog(req.params.username, limit) });
  });

  app.use((_req, res) => res.status(404).json({ ok: false, error: 'not-found' }));

  // Return JSON errors consistently (including 401 from requireSecret).
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[Charon] Unhandled error:', err);
    res.status(status).json({ ok: false, error: err.code || err.message || 'internal-error' });
  });

  return app;
}

module.exports = { createApp };
