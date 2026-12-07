# Quartia StreamerBot — Template C# (Jembatan ke Bank)

Kode **C# siap tempel** untuk Streamer.bot (Kasir) yang berkomunikasi dengan
**Bank** di `../QuartiaPoints-Clean`.

Setiap file `.cs` = **1 sub-action lengkap** (`Core > C# > Execute C# Code`).
Cukup tempel & jalan.

## Peta File

| File | Fitur | Endpoint Bank |
|------|-------|---------------|
| `01-FirstWord-Credit.cs` | First Word (+100) | `POST /api/credit` |
| `02-PresentViewer-Credit.cs` | PresentViewer | `POST /api/credit` |
| `03-Redeem-Spend.cs` | Logic Redeem | `POST /api/spend` |
| `04-CheckBalance-Check.cs` | Check Balance (`!points`) | `GET /api/check/:username` |
| `05-GiftPoints-Transfer.cs` | Gift (`!giftpoints`) | `POST /api/transfer` |
| `06-AddPointsButton-Credit.cs` | Add Points (button) | `POST /api/credit` |
| `07-Gacha2.0.cs` | Gacha (`!gacha`) | `POST /api/gacha` |

## Prasyarat

1. **Bank** berjalan di `http://localhost:4440` (lihat `../QuartiaPoints-Clean`).
2. **Global Variable `QuartiaApiKey`** diset di Streamer.bot
   (nilai = `API_SECRET` dari `.env` Bank). Semua file membacanya otomatis.

## Pemasangan

1. Buka action tujuan di Streamer.bot.
2. Hapus sub-action C# / global variable yang lama.
3. Tambahkan sub-action `Core > C# > Execute C# Code`.
4. Tempel seluruh isi file `.cs` yang sesuai → Compile.

Catatan per-fit ur (ringkas):
- **01**: tambah +100 → lanjutkan Play Sound.
- **02**: pastikan arg `users` & `isLive` tersedia; credit per user.
- **03**: wajib tambah If/Else `%SpentOk%` setelahnya (True → efek/pesan sukses; False → pesan kurang + hapus cooldown + Break). Biaya dibaca dari arg "cost" atau Global `RedeemCost`.
- **04**: If/Else `%DecayLost%` > 0 → pesan basi.
- **05**: semua validasi lama dipertahankan; cek `%pointsUpdateComplete%` / `%notEnoughPoints%`.
- **06**: pertahankan pesan `%invalidAmount%` / sukses.
- **07**: menampilkan hasil bersih; cooldown global 10 dtk.

## Keamanan

- Jangan pernah meletakkan nilai `API_SECRET` di kode — selalu lewat Global Variable `QuartiaApiKey`.
- Ganti secret → ganti nilai Global Variable, tanpa edit kode.
