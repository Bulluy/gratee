# TikTok LIVE Bridge — The Gatekeeper

Folder ini berisi server bridge lokal berbasis Node.js (`tiktok-live-connector` + `ws`) untuk meneruskan event siaran TikTok LIVE langsung ke game **The Gatekeeper: TikTok Live Edition**.

## Cara Menjalankan

1. Masuk ke folder `bridge`:
   ```bash
   cd bridge
   ```
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Jalankan bridge dengan username akun TikTok yang sedang LIVE (tanpa `@`):
   ```bash
   TIKTOK_USERNAME=nama_akun_tiktok npm start
   ```
   Atau langsung lewat argumen:
   ```bash
   node server.mjs nama_akun_tiktok
   ```
4. Buka menu **TikTok** di dalam game, pastikan alamat WebSocket terisi `ws://localhost:8080`, lalu klik **Hubungkan LIVE**.

## Event yang Didukung

- `comment`: Komentar penonton menjadi pengunjung NPC di depan gerbang.
- `gift`:
  - Gift kecil/menengah: Upaya suap ke penjaga (reaksi lucu + partikel koin).
  - Gift >= batas **VIP Pass** (default 50 koin): Memajukan antrean penonton ke baris paling depan.
  - Gift >= batas **Bantuan Hukum** (default 100 koin atau Galaxy/Lion): Membebaskan 1 tahanan dari sel 3D.
- `follow`: Penonton yang baru follow otomatis disambut sebagai Warga Baru di antrean.
- `like`: Tiap kelipatan 15 like memicu sorakan emas dan kibaran bendera kerajaan lebih kencang.
- `share` & `join`: Menampilkan notifikasi siaran dan toast OBS.

## Format JSON Custom Bridge

Jika Anda memakai skrip bridge sendiri, kirim payload JSON ke klien WebSocket dengan format:

```json
{ "type": "comment", "uniqueId": "budi_99", "comment": "Mau masuk ke pasar kota!", "profilePictureUrl": "https://..." }
{ "type": "gift", "uniqueId": "sultan_id", "giftName": "Perfume", "coins": 20, "repeatCount": 1 }
{ "type": "like", "uniqueId": "rina_live", "likeCount": 15 }
{ "type": "follow", "uniqueId": "warga_baru" }
{ "type": "share", "uniqueId": "pendukung_setia" }
{ "type": "join", "uniqueId": "tamu_senja" }
```
