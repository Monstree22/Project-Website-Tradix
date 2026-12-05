# Cara menambah Market Outlook

Satu analisa = satu file `.md` di folder ini. Nama file: `TAHUN-BULAN-TANGGAL-judul-singkat.md`
(mis. `2026-12-08-btc-mingguan.md`). Nama file menjadi alamat halaman: `/outlook/2026-12-08-btc-mingguan/`.

File ini (README.md) tidak ikut tampil di website.

## Bagian atas (wajib diisi)

```yaml
---
title: BTC minggu ini: tunggu retest 95k            # judul pendek
summary: Satu-dua kalimat ringkasan untuk daftar & Google.
date: 2026-12-08                                   # tanggal analisa (YYYY-MM-DD)
author: zean                                       # zean (crypto) / koh (forex) / kenzo
market: crypto                                     # crypto atau forex
pair: BTCUSDT                                      # mis. BTCUSDT, ETHUSDT, XAUUSD, EURUSD
timeframe: 4H                                      # timeframe utama
priceAtPost: 97.250 USD                            # harga saat analisa dibuat (opsional)
chart: /images/outlook/2026-12-08-btc.webp         # screenshot chart (opsional, lihat bawah)
chartAlt: Chart BTC 4H dengan zona support 95k     # deskripsi gambar (wajib kalau ada chart)
source: https://www.tradingview.com/chart/...      # link TradingView (opsional)
levels:                                            # level penting (opsional)
  - label: Support
    value: 95.000
  - label: Resistance
    value: 101.500
---
```

## Isi

- `## Judul bagian` untuk tiap bagian (konteks, skenario bullish, skenario bearish, dst).
- Daftar pakai `- poin`.
- Satu `> kutipan` untuk catatan penting / pengingat risiko.
- Selalu tutup dengan bagian `## Disclaimer`.

## Gambar chart

Screenshot dari TradingView (kamera → "Unduh gambar"), simpan sebagai `.webp` lebar ±1800px di
`public/images/outlook/`. Kalau belum bisa convert, kirim saja PNG-nya ke admin/Claude.

## Aturan

- Analisa = pandangan pribadi, bukan ajakan. Jangan janji profit.
- Tulis harga saat analisa dibuat supaya pembaca tahu konteksnya.
- Kalau analisa lama ternyata meleset, jangan dihapus: tambahkan bagian `## Update` di bawahnya.
