# Charon Streamer.bot — C# Templates (Cashier)

Copy-and-paste **C# sub-actions** for Streamer.bot (the **Cashier**) that talk to
[Charon Bank](../backend/README.md) over HTTP.

Each `.cs` file is one complete sub-action (`Core > C# > Execute C# Code`).
Paste the whole file into the target action and compile.

## File map

| File | Feature | Bank endpoint |
|------|---------|---------------|
| `01-FirstWord-Credit.cs` | First Word (+100 points) | `POST /api/credit` |
| `02-PresentViewer-Credit.cs` | PresentViewer (+10/minute) | `POST /api/credit` |
| `03-Redeem-Spend.cs` | Redeem logic | `POST /api/spend` |
| `04-CheckBalance-Check.cs` | Check balance (`!points`) | `GET /api/check/:username` |
| `05-GiftPoints-Transfer.cs` | Gift points (`!giftpoints`) | `POST /api/transfer` |
| `06-AddPointsButton-Credit.cs` | Add points button | `POST /api/credit` |
| `07-Gacha2.0.cs` | Gacha (`!gacha`) | `POST /api/gacha` |

## Prerequisites

1. Charon Bank is running at `http://localhost:4440` (see `../backend`).
   If you change `PORT` in the Bank's `.env`, update `BankBase` in the `.cs` files.
2. Set the Streamer.bot **Global Variable `CharonApiKey`** to the value of
   `API_SECRET` from the Bank's `.env`. Every template reads it automatically.

## Installation

1. Open the target action in Streamer.bot.
2. Remove the old C# sub-action / global variable logic.
3. Add a `Core > C# > Execute C# Code` sub-action.
4. Paste the entire contents of the matching `.cs` file, then compile.

### Per-file notes

- **01**: credits +100 points, then continue to your Play Sound sub-action.
- **02**: make sure the `users` and `isLive` arguments are available; credits each user.
- **03**: add an If/Else on `%SpentOk%` afterwards (True -> success effect/message;
  False -> insufficient-points message + clear cooldown + Break). The cost is read
  from an argument whose name contains `cost`, or from the global `RedeemCost`.
- **04**: add an If/Else on `%DecayLost%` > 0 to display a stale-points notice.
- **05**: keeps the existing chat validations; check `%pointsUpdateComplete%` and `%notEnoughPoints%`.
- **06**: keep the existing `%invalidAmount%` and success messages.
- **07**: displays the net result; has a 10-second global cooldown.

## Security

- Never hardcode `API_SECRET` in C# code — always read the `CharonApiKey` global variable.
- To rotate the secret, update the Bank's `.env` and the global variable; no code edits needed.
