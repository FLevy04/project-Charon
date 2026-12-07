# Quartia Points — Bank SQLite

Backend **Bank** poin untuk sistem poin **Streamer.bot (Kasir)**.
Menyimpan saldo & riwayat transaksi di **SQLite**, terpisah dari Streamer.bot.

## Fitur

- Tambah poin (credit)
- Cek saldo (balance) + decay (check)
- Potong poin atomik (spend, untuk redeem)
- Transfer antar user (gift)
- Gacha (mesin pengganda, RNG bank-side & atomik)
- Decay ("Poin Basi") — diterapkan otomatis di spend/transfer/gacha/check
- Leaderboard & riwayat transaksi

## Teknologi

- Node.js 18+
- Express 4
- better-sqlite3

## Setup & menjalankan

```bash
cd quartia-points
npm install
cp .env.example .env   # lalu isi API_SECRET
npm start
```

Default: `http://localhost:4440`

## Variabel environment (file `.env`)

| Nama | Keterangan |
|------|-----------|
| `PORT` | Port server (default 4440) |
| `DB_PATH` | Lokasi file SQLite (default `data/quartia.db`) |
| `API_SECRET` | Kunci API; jika diisi, semua request wajib header `X-API-Key` |

## Endpoint

| Method | Path | Fungsi |
|--------|------|--------|
| GET | `/health` | Health check |
| POST | `/api/credit` | Tambah poin `{username, amount, reason}` |
| GET | `/api/balance/:username` | Baca saldo |
| GET | `/api/check/:username` | Cek saldo + decay |
| POST | `/api/spend` | Potong atomik `{username, amount}` (redeem) |
| POST | `/api/transfer` | Gift `{from, to, amount}` |
| POST | `/api/gacha` | Gacha `{username, bet}` |
| GET | `/api/leaderboard` | Top user `?limit=&offset=` |
| GET | `/api/log/:username` | Riwayat transaksi user |

Contoh:
```bash
curl -X POST localhost:4440/api/credit \
  -H "Content-Type: application/json" \
  -H "X-API-Key: <secret>" \
  -d '{"username":"budi","amount":100,"reason":"firstword"}'
```

## Gacha

- Rate dinamis: saldo kecil → lebih beruntung, saldo besar → lebih berisiko.
- Konfigurasi tier ada di tabel `gacha_config` (edit via SQLite Viewer, tanpa restart).
- Seeder default terisi otomatis.

## Catatan

- WAL mode; file DB dibuat otomatis di `data/quartia.db`.
- Proteksi via `API_SECRET` (header `X-API-Key`).
- Untuk produksi publik, letakkan di belakang reverse-proxy + HTTPS.
