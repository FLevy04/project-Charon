# Charon Bank — Points Ledger API

Charon Bank is the central **Bank** service of **project-Charon**. It owns all
point balances and transaction history in SQLite; Streamer.bot (the **Cashier**)
holds the chat/redemption logic and calls this API over HTTP.

Having one authoritative ledger makes balances easy to inspect, compare, and
back up, and prevents race conditions during redeem and gacha operations.

## Features

- Credit points (`/api/credit`)
- Read balance (`/api/balance/:username`)
- Check balance + apply decay (`/api/check/:username`)
- Atomic point spending for redeem (`/api/spend`)
- Point transfers between users (`/api/transfer`)
- Bank-side, atomic gacha multiplier game (`/api/gacha`)
- "Stale points" decay applied automatically on spend / transfer / gacha / check
- Leaderboard and per-user transaction history

## Requirements

- Node.js 18+
- npm

## Setup

```bash
cd backend
npm install
cp .env.example .env   # then set API_SECRET to a strong random string
npm start
```

The API listens on `http://localhost:4440` by default.

Run the test suite:

```bash
npm test
```

Check connectivity from another device (no Streamer.bot required):

```bash
npm run check -- http://<bank-ip>:4440 <API_SECRET>
# or directly: node scripts/check-connection.js http://<bank-ip>:4440
```

`GET /health` is public, so a browser on the Streamer.bot device can simply open
`http://<bank-ip>:4440/health` and should see
`{"ok":true,"service":"project-charon","time":"..."}`. Make sure TCP port 4440
is allowed through the Windows Firewall on the Bank device.

## Environment variables (`.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | HTTP port | `4440` |
| `DB_PATH` | Path to the SQLite database file | `data/charon.db` |
| `API_SECRET` | Shared secret; when set, all `/api/*` requests require `X-API-Key` | unset (auth disabled) |
| `DECAY_FORCE_LOSE` | Test hook: force a deterministic decay loss in points | unset |

## Endpoints

All `/api/*` endpoints require the `X-API-Key: <API_SECRET>` header when
`API_SECRET` is configured.

| Method | Path | Purpose | Body / Query |
|--------|------|---------|--------------|
| GET | `/health` | Health check (public) | — |
| POST | `/api/credit` | Add points | `{ username, amount, reason?, note?, platform_id? }` |
| GET | `/api/balance/:username` | Read balance (no decay) | — |
| GET | `/api/check/:username` | Read balance and apply decay | — |
| POST | `/api/spend` | Atomically deduct points (redeem) | `{ username, amount, reason?, note?, platform_id? }` |
| POST | `/api/transfer` | Gift points to another user | `{ from, to, amount, note? }` |
| POST | `/api/gacha` | Play gacha (minimum bet: 100) | `{ username, bet }` |
| GET | `/api/leaderboard` | Top balances | `?limit=10&offset=0` |
| GET | `/api/log/:username` | Transaction history | `?limit=50` |

Example:

```bash
curl -X POST http://localhost:4440/api/credit \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <your-secret>" \
  -d '{"username":"alice","amount":100,"reason":"firstword"}'
```

### Status codes

- `200` — success
- `400` — validation error (`min-bet`, `cannot-gift-self`, invalid fields, etc.)
- `401` — missing or invalid `X-API-Key`
- `402` — `insufficient` balance
- `404` — unknown route

## Decay rules ("stale points")

Applied before any balance check in spend, transfer, gacha, and check:

- Balance `>= 5000`: 15% chance to lose 1%–15% (tier 1)
- Balance `>= 20000`: 30% chance to lose 10%–35% (tier 2)

Every loss is recorded as a negative `decay` entry in `points_log` and returned
in the `decay` field of the response so the Cashier can notify the viewer.

## Gacha

- Dynamic odds: low balances are luckier (`userFactor` up to `1.15`), high
  balances are riskier (`userFactor` down to `0.85`).
- Tier ranges and multipliers live in the `gacha_config` SQLite table and can
  be edited with any SQLite editor without restarting the server.
- Default tiers are seeded automatically when the table is empty:
  `burned`, `partial`, `small`, `normal`, `large`, `jackpot`.
- Winnings are capped at the current balance; a `burned` roll loses the whole bet.

## Database & security

- SQLite runs in WAL mode; the database file is created automatically at
  `data/charon.db` (ignored by git).
- Never commit `.env` or any database file.
- `API_SECRET` is a simple shared-secret layer. For public deployments, put
  Charon Bank behind a reverse proxy with HTTPS.
