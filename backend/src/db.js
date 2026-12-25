const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');
const config = require('./config');

// ---------------------------------------------------------------------------
// Database setup
// ---------------------------------------------------------------------------

const DB_PATH = config.dbPath;
const DB_DIR = path.dirname(DB_PATH);
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

// Schema: users hold balances, points_log is the immutable ledger,
// gacha_config stores the configurable multiplier tiers.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT NOT NULL UNIQUE,
    platform_id TEXT,
    total_points INTEGER NOT NULL DEFAULT 0,
    last_seen   TEXT
  );

  CREATE TABLE IF NOT EXISTS points_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT NOT NULL,
    delta      INTEGER NOT NULL,
    reason     TEXT NOT NULL,
    note       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_points_log_username ON points_log(username);
  CREATE INDEX IF NOT EXISTS idx_points_log_created ON points_log(created_at);

  CREATE TABLE IF NOT EXISTS gacha_config (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    tier     TEXT NOT NULL,
    roll_min INTEGER NOT NULL,
    roll_max INTEGER NOT NULL,
    mult_min REAL NOT NULL,
    mult_max REAL NOT NULL,
    label    TEXT
  );
`);

// Seed the default gacha tiers only when the table is empty.
// Tiers can be tuned later with a SQLite editor without restarting the server.
if (db.prepare('SELECT COUNT(*) AS n FROM gacha_config').get().n === 0) {
  const insertTier = db.prepare(`
    INSERT INTO gacha_config (tier, roll_min, roll_max, mult_min, mult_max, label)
    VALUES (@tier, @roll_min, @roll_max, @mult_min, @mult_max, @label)
  `);
  const defaultTiers = [
    { tier: 'burned',  roll_min: 1,  roll_max: 35, mult_min: 0.00, mult_max: 0.00, label: 'Burned' },
    { tier: 'partial', roll_min: 36, roll_max: 55, mult_min: -0.50, mult_max: -0.25, label: 'Partial Burn' },
    { tier: 'small',   roll_min: 56, roll_max: 75, mult_min: 0.05, mult_max: 0.30, label: 'Small Growth' },
    { tier: 'normal',  roll_min: 76, roll_max: 90, mult_min: 0.30, mult_max: 0.60, label: 'Normal Growth' },
    { tier: 'large',   roll_min: 91, roll_max: 98, mult_min: 0.60, mult_max: 1.00, label: 'Large Growth' },
    { tier: 'jackpot', roll_min: 99, roll_max: 100, mult_min: 1.00, mult_max: 2.00, label: 'Jackpot' },
  ];
  db.transaction(() => defaultTiers.forEach((tier) => insertTier.run(tier)))();
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Return the user row, creating a zero-balance user if needed. */
function ensureUser(username, platformId = null) {
  const clean = String(username || '').trim();
  if (!clean) throw new Error('username is required');

  const existing = db.prepare('SELECT * FROM users WHERE username = ?').get(clean);
  if (existing) {
    db.prepare("UPDATE users SET last_seen = datetime('now') WHERE username = ?").run(clean);
    return existing;
  }

  const info = db
    .prepare("INSERT INTO users (username, platform_id, last_seen) VALUES (?, ?, datetime('now'))")
    .run(clean, platformId || null);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
}

/** Append an entry to the transaction ledger. */
function logTransaction(username, delta, reason, note = null) {
  db.prepare('INSERT INTO points_log (username, delta, reason, note) VALUES (?, ?, ?, ?)')
    .run(String(username).trim(), delta, reason, note);
}

// ---------------------------------------------------------------------------
// Core operations
// ---------------------------------------------------------------------------

/** Credit points to a user. */
function addPoints({ username, amount, reason, note = null, platform_id = null }) {
  const amountInt = Math.floor(Number(amount) || 0);
  if (amountInt <= 0) return { ok: false, error: 'amount must be positive' };

  const user = ensureUser(username, platform_id);
  db.prepare("UPDATE users SET total_points = total_points + ?, last_seen = datetime('now') WHERE id = ?")
    .run(amountInt, user.id);
  logTransaction(user.username, amountInt, reason, note);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return { ok: true, username: updated.username, balance: updated.total_points, added: amountInt };
}

/** Deduct points atomically (redeem). Decay is applied before the balance check. */
function spendPoints({ username, amount, reason, note = null, platform_id = null }) {
  const amountInt = Math.floor(Number(amount) || 0);
  if (amountInt < 0) return { ok: false, error: 'amount cannot be negative' };
  if (amountInt === 0) {
    return { ok: true, username: String(username).trim(), balance: getBalance(username).balance, spent: 0, decay: { tier: 0, lost: 0, applied: false } };
  }

  const tx = db.transaction(() => {
    const user = ensureUser(username, platform_id);
    const decay = applyDecay(username, user.total_points);
    let current = decay.balance;
    if (decay.lost > 0) logTransaction(username, -decay.lost, 'decay', `Tier ${decay.tier}`);

    if (current < amountInt) {
      return { ok: false, error: 'insufficient', username: user.username, balance: current, decay };
    }

    const newBalance = current - amountInt;
    db.prepare("UPDATE users SET total_points = ?, last_seen = datetime('now') WHERE id = ?")
      .run(newBalance, user.id);
    logTransaction(user.username, -amountInt, reason, note);

    return { ok: true, username: user.username, balance: newBalance, spent: amountInt, decay };
  });
  return tx();
}

/** Transfer points between users (gift). Decay is applied to the sender first. */
function transferPoints({ fromUsername, toUsername, amount, reason = 'gift-out', note = null }) {
  const amountInt = Math.floor(Number(amount) || 0);
  if (amountInt <= 0) return { ok: false, error: 'amount must be positive' };

  const tx = db.transaction(() => {
    const from = ensureUser(fromUsername);
    const to = ensureUser(toUsername);

    if (from.id === to.id) return { ok: false, error: 'cannot-gift-self' };

    const decay = applyDecay(from.username, from.total_points);
    let fromCurrent = decay.balance;
    if (decay.lost > 0) logTransaction(from.username, -decay.lost, 'decay', `Tier ${decay.tier}`);

    if (fromCurrent < amountInt) {
      return { ok: false, error: 'insufficient', username: from.username, balance: fromCurrent, decay };
    }

    db.prepare("UPDATE users SET total_points = ?, last_seen = datetime('now') WHERE id = ?")
      .run(fromCurrent - amountInt, from.id);
    db.prepare("UPDATE users SET total_points = total_points + ?, last_seen = datetime('now') WHERE id = ?")
      .run(amountInt, to.id);

    logTransaction(from.username, -amountInt, reason, note || `to ${to.username}`);
    logTransaction(to.username, amountInt, 'gift-in', `from ${from.username}`);

    const fromUpdated = db.prepare('SELECT * FROM users WHERE id = ?').get(from.id);
    const toUpdated = db.prepare('SELECT * FROM users WHERE id = ?').get(to.id);

    return {
      ok: true,
      from: { username: fromUpdated.username, balance: fromUpdated.total_points },
      to: { username: toUpdated.username, balance: toUpdated.total_points },
      amount: amountInt,
      decay,
    };
  });
  return tx();
}

/** Read the balance without mutating state (no decay applied). */
function getBalance(username) {
  const user = ensureUser(username);
  return { username: user.username, balance: user.total_points };
}

/** Check the balance and apply decay (used by the `!points` command). */
function checkPoints(username) {
  const tx = db.transaction(() => {
    const user = ensureUser(username);
    const decay = applyDecay(user.username, user.total_points);
    if (decay.lost > 0) {
      db.prepare("UPDATE users SET total_points = ?, last_seen = datetime('now') WHERE id = ?")
        .run(decay.balance, user.id);
      logTransaction(user.username, -decay.lost, 'decay', `Tier ${decay.tier}`);
    }
    return { username: user.username, balance: decay.balance, decay };
  });
  return tx();
}

/**
 * "Stale points" decay:
 *   Tier 1: balance >= 5000  -> 15% chance, lose 1%-15%
 *   Tier 2: balance >= 20000 -> 30% chance, lose 10%-35%
 *
 * Returns a decay descriptor; the caller decides whether to persist the loss.
 * Set DECAY_FORCE_LOSE to a positive integer for deterministic tests.
 */
function applyDecay(username, currentPoints) {
  const result = { tier: 0, lost: 0, balance: currentPoints, applied: false };

  const forced = Number.parseInt(process.env.DECAY_FORCE_LOSE || config.decayForceLose, 10);
  if (Number.isFinite(forced) && forced > 0 && forced < currentPoints) {
    result.tier = 1;
    result.lost = forced;
    result.balance = currentPoints - forced;
    result.applied = true;
    return result;
  }

  const tier2 = 20000;
  const tier1 = 5000;
  const chance2 = 0.30;
  const chance1 = 0.15;
  const roll = Math.random();

  if (currentPoints >= tier2) {
    if (roll <= chance2) {
      const pct = Math.random() * (0.35 - 0.10) + 0.10;
      const lost = Math.floor(currentPoints * pct);
      result.tier = 2;
      result.lost = lost;
      result.balance = currentPoints - lost;
      result.applied = true;
    }
  } else if (currentPoints >= tier1) {
    if (roll <= chance1) {
      const pct = Math.random() * (0.15 - 0.01) + 0.01;
      const lost = Math.floor(currentPoints * pct);
      result.tier = 1;
      result.lost = lost;
      result.balance = currentPoints - lost;
      result.applied = true;
    }
  }

  return result;
}

/**
 * Gacha: bank-side, atomic point multiplier game.
 * Dynamic odds: smaller balances are luckier, larger balances are riskier.
 * Tier selection uses `gacha_config`; profit is bet * random(mult_min, mult_max).
 */
function gacha(username, bet) {
  const betInt = Math.floor(Number(bet) || 0);
  if (betInt < 100) {
    return { ok: false, error: 'min-bet', message: 'Minimum gacha bet is 100 points' };
  }

  const tx = db.transaction(() => {
    const user = ensureUser(username);
    const decay = applyDecay(user.username, user.total_points);
    let current = decay.balance;
    if (decay.lost > 0) logTransaction(user.username, -decay.lost, 'decay', `Tier ${decay.tier}`);

    if (current < betInt) return { ok: false, error: 'insufficient', balance: current, decay };

    // userFactor shifts the roll: < 1 is riskier, > 1 is luckier.
    let userFactor = 1.0;
    if (current >= 20000) userFactor = 0.85;
    else if (current >= 10000) userFactor = 0.92;
    else if (current >= 5000) userFactor = 1.0;
    else if (current >= 1000) userFactor = 1.08;
    else userFactor = 1.15;

    const tiers = db.prepare('SELECT * FROM gacha_config ORDER BY roll_min ASC').all();
    if (tiers.length === 0) return { ok: false, error: 'no-config' };

    const roll = Math.floor(Math.random() * 100) + 1;
    const adjustedRoll = Math.max(1, Math.min(100, Math.round(roll * userFactor)));

    let chosen = null;
    for (const tier of tiers) {
      if (adjustedRoll >= tier.roll_min && adjustedRoll <= tier.roll_max) {
        chosen = tier;
        break;
      }
    }
    if (!chosen) chosen = tiers[tiers.length - 1];

    const multiplier = chosen.mult_min + Math.random() * (chosen.mult_max - chosen.mult_min);
    let profit = Math.round(betInt * multiplier);
    if (chosen.mult_max === 0) profit = -betInt; // total burn loses the whole bet
    if (profit > current) profit = current;      // winnings cannot exceed the balance

    const newBalance = current + profit;
    db.prepare("UPDATE users SET total_points = ?, last_seen = datetime('now') WHERE id = ?")
      .run(newBalance, user.id);
    logTransaction(user.username, profit, 'gacha', `${chosen.tier} (roll ${roll}, bet ${betInt})`);

    return {
      ok: true,
      username: user.username,
      bet: betInt,
      won: profit, // positive = win, negative = loss
      result: chosen.tier,
      label: chosen.label || chosen.tier,
      roll,
      balance: newBalance,
      decay,
    };
  });
  return tx();
}

/** Top N users ordered by balance (with pagination). */
function leaderboard(limit = 10, offset = 0) {
  const maxLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const off = Math.max(0, Number(offset) || 0);
  return db.prepare(`
    SELECT username, total_points AS balance, last_seen
    FROM users
    ORDER BY total_points DESC, username ASC
    LIMIT ? OFFSET ?
  `).all(maxLimit, off);
}

/** Recent transaction history for one user. */
function getLog(username, limit = 50) {
  const maxLimit = Math.min(500, Math.max(1, Number(limit) || 50));
  return db.prepare(`
    SELECT id, delta, reason, note, created_at
    FROM points_log
    WHERE username = ?
    ORDER BY id DESC
    LIMIT ?
  `).all(String(username).trim(), maxLimit);
}

module.exports = {
  db,
  ensureUser,
  logTransaction,
  addPoints,
  spendPoints,
  transferPoints,
  getBalance,
  checkPoints,
  applyDecay,
  gacha,
  leaderboard,
  getLog,
};
