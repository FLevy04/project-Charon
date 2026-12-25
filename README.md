# project-Charon — Streamer Points System

A centralized **SQLite Bank** for streamer viewer points, paired with ready-to-paste
**Streamer.bot C# templates** (the **Cashier**).

```
┌─────────────────────────┐   HTTP (X-API-Key)   ┌──────────────────────────┐
│  Streamer.bot (Cashier) │ ───────────────────► │  Charon Bank (Node/SQLite)│
│   • YouTube chat        │                      │   • balances & ledger     │
│   • feature logic       │                      │   • decay, gacha, etc.    │
└─────────────────────────┘                      └──────────────────────────┘
```

- **Charon Bank** is the single source of truth for balances and transactions.
- **Streamer.bot** handles chat commands, redemption effects, and viewer messages.
- Integration uses HTTP JSON with a shared secret in the `X-API-Key` header.

## Repository layout

| Folder | Contents |
|--------|----------|
| `backend/` | Charon Bank — Node.js + Express + SQLite ledger API |
| `streamerbot/` | C# sub-action templates for Streamer.bot |

## Quick start

**1. Run the Bank:**

```bash
cd backend
npm install
cp .env.example .env   # set API_SECRET to a strong random string
npm start
```

Verify with `curl http://localhost:4440/health`. The database is created
automatically at `backend/data/charon.db`.

**2. Set the Global Variable in Streamer.bot:**

- `CharonApiKey` = `API_SECRET` from `backend/.env`.

**3. Install the C# templates** into the corresponding actions
(see [streamerbot/README.md](streamerbot/README.md)).

**4. Run the tests** (optional):

```bash
cd backend
npm test
```

## Features

- First Word (+100) and PresentViewer (+10/minute) crediting
- Redeem with atomic check-and-deduct in a single SQLite transaction
- Balance check with "stale points" decay
- Gift Points (transfer between users)
- Gacha 2.0 (bank-side RNG, dynamic odds, configurable tiers)
- Decay applied across spend / transfer / gacha / check, with viewer notifications
- Leaderboard and per-user transaction history

## API overview

See [backend/README.md](backend/README.md) for the full endpoint reference,
environment variables, decay rules, and gacha configuration.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/health` | Health check |
| POST | `/api/credit` | Add points |
| GET | `/api/balance/:username` | Read balance |
| GET | `/api/check/:username` | Check balance + apply decay |
| POST | `/api/spend` | Atomic deduction (redeem) |
| POST | `/api/transfer` | Gift points |
| POST | `/api/gacha` | Play gacha |
| GET | `/api/leaderboard` | Top balances |
| GET | `/api/log/:username` | Transaction history |

## Security

- `API_SECRET` lives in `backend/.env`; all `/api/*` requests require `X-API-Key`.
- Never commit `.env` or database files (`data/`).
- For public deployments, put Charon Bank behind a reverse proxy with HTTPS.

## License

MIT — see [LICENSE](LICENSE).
