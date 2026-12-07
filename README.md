# Quartia Points — Sistem Poin Streamer.bot (Bank + Kasir)

Sistem poin berbasis **Bank SQLite** di luar Streamer.bot, dengan **Streamer.bot
sebagai kasir**. Data poin terpusat, mudah dilihat, dibandingkan, dan dibackup.

## Arsitektur

```
┌───────────────────────┐   HTTP (X-API-Key)   ┌────────────────────────┐
│  Streamer.bot (Kasir) │ ───────────────────► │  Bank (Node.js/SQLite)  │
│   • chat YouTube       │                      │   • saldo & riwayat      │
│   • semua logika fitur │                      │   • decay, gacha, dsb.  │
└───────────────────────┘                      └────────────────────────┘
```

- **Bank** = satu-satunya sumber kebenaran untuk saldo & transaksi (SQLite).
- **Kasir** = Streamer.bot; memegang semua logika system & efek redeem.
- Integrasi lewat HTTP + header `X-API-Key`.

## Isi Repo

| Folder | Isi |
|--------|-----|
| `QuartiaPoints-Clean/` | **Bank** (Node.js + Express + SQLite) — versi bersih untuk deploy |
| `QuartiaStreamerBot-Clean/` | **Template C#** untuk Streamer.bot — versi bersih |

> `QuartiaPoints/` dan `QuartiaStreamerBot/` (tanpa "-Clean") adalah folder kerja
> aktif; isi bersih adalah versi yang siap di-upload/shared.

## Mulai Cepat

**1. Jalankan Bank:**
```bash
cd QuartiaPoints-Clean
npm install
cp .env.example .env   # isi API_SECRET dengan string acak/kuat
npm start
```

**2. Set Global Variable di Streamer.bot:**
- `QuartiaApiKey` = nilai `API_SECRET` dari `.env` Bank.

**3. Pasang template C#** ke action yang sesuai (lihat `QuartiaStreamerBot-Clean/README.md`).

## Fitur

- First Word (+100), PresentViewer (+10/menit)
- Redeem (potong atomik, cek + potong dalam satu transaksi)
- Check Balance + decay ("poin basi")
- Gift Points (transfer antar user)
- Gacha 2.0 (RNG bank-side, rate dinamis, hasil bersih)
- Decay diterapkan di semua alur, dengan notifikasi ke user
- Leaderboard & riwayat transaksi (untuk web)

## Endpoint Bank

Lihat `QuartiaPoints-Clean/README.md` untuk daftar lengkap endpoint.

## Keamanan

- `API_SECRET` di `.env`; semua request wajib header `X-API-Key`.
- Jangan pernah commit `.env` atau file DB (`data/`).
- Untuk produksi publik, gunakan reverse-proxy + HTTPS.
