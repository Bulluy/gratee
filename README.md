# The Gatekeeper: TikTok Live Edition

Game interaktif 3D penjagaan gerbang kerajaan untuk siaran **TikTok LIVE** Indonesia. Penonton yang mengirim komentar atau gift di live chat muncul langsung sebagai karakter pengunjung 3D di depan gerbang, membawa peran dan alasan masing-masing yang diperiksa oleh **Penjaga AI (Gemini)** beserta sulih suara karakter.

---

## Fitur Utama

- **Dunia Kerajaan & Penjara 3D (Three.js + WebGL):** Gerbang besi bergerak, pos penjagaan, kerumunan warga, obor berkedip, serta sayap penjara 4 sel yang menampilkan tahanan secara nyata.
- **Integrasi TikTok LIVE (`bridge/`):** Mengubah komentar, gift, like, follow, share, dan member join menjadi aksi langsung di panggung 3D.
- **Jalur Gift Otomatis:** Gift suap dan VIP Pass dapat langsung membukakan gerbang (dengan pengecualian moderasi keamanan kerajaan dan batas kuota per 10 menit).
- **Warkat Izin Gerbang (`GatePermitCard`):** Kartu perkamen berisi identitas pemohon, kutipan alasan kunjungan, peran yang diajukan, meter kecurigaan (0–100), cap status, serta lencana **JALUR GIFT**.
- **AI Dinamis & Suara Karakter:** Menggunakan Gemini API di sisi server (`/api/visitor-profile`, `/api/guard-dialogue`, `/api/guard-verdict`, `/api/tts`) dengan fallback lokal otomatis bila server/kuota AI sedang tidak tersedia.
- **6 Event Kerajaan Dinamis:** Transisi atmosfer 3D mulus (kabut tebal, senja festival, malam tanpa bulan, siaga bandit, kafilah pedagang, inspeksi raja) lengkap dengan efek suara dan pengubah skor reputasi.
- **Siap Siaran:** Mode OBS Overlay (4 sudut), Mode Potret `9:16`, Papan Peringkat penonton, Riwayat Keputusan, dan Rekap Sesi yang siap disalin.

---

## Instalasi & Menjalankan Aplikasi

### 1. Prasyarat
- **Node.js 20+** (disarankan Node 22)
- **NPM**
- **GEMINI_API_KEY** dari Google AI Studio (opsional — game tetap bisa berjalan dengan mode lokal/fallback bila belum diisi, namun fitur dialog/vonis/suara AI Gemini membutuhkan API key aktif)

### 2. Konfigurasi `.env`
Buat file `.env` di root proyek (mengacu pada `.env.example`):

```env
GEMINI_API_KEY="MASUKKAN_API_KEY_GEMINI_ANDA"
APP_URL="http://localhost:3000"
```

> **Keamanan:** Semua pemanggilan Gemini API dan TTS dijalankan lewat server Express (`/api/*`). API key tidak pernah dikirim ke browser.

### 3. Jalankan Server & Aplikasi
```bash
npm install
npm run dev
```
Aplikasi dan API server berjalan di `http://localhost:3000`.

Untuk build produksi:
```bash
npm run build
npm run start
```

---

## Menyiapkan Bridge TikTok LIVE (`bridge/`)

Folder `bridge/` berisi server WebSocket lokal berbasis `tiktok-live-connector` dan `ws` yang meneruskan event dari room TikTok LIVE Anda ke game.

1. Masuk ke folder `bridge` dan pasang dependensinya:
   ```bash
   cd bridge
   npm install
   ```
2. Jalankan bridge dengan username akun TikTok yang sedang LIVE (tanpa `@`):
   ```bash
   TIKTOK_USERNAME=nama_akun_tiktok npm start
   ```
   atau lewat argumen baris perintah:
   ```bash
   node server.mjs nama_akun_tiktok
   ```
   Port default WebSocket adalah `8080` (`BRIDGE_PORT=8080`).
3. Di dalam game, buka tab **TikTok**, pastikan URL WebSocket mengarah ke `ws://localhost:8080`, lalu klik **Hubungkan LIVE**.

---

## Event TikTok yang Didukung & Format JSON

| Event | Perilaku di Dalam Game |
| --- | --- |
| `comment` | Penonton masuk ke antrean NPC di depan gerbang membawa komentar dan foto profilnya. |
| `gift` | Memicu **Jalur Gift** (suap atau VIP Pass) untuk izin masuk cepat, membebaskan tahanan (jika melewati `bailGiftThreshold` / Galaxy / Lion), atau efek koin/antrean jika Jalur Gift dimatikan. |
| `follow` | Menyambut pengikut baru sebagai **Warga Baru** di antrean gerbang. |
| `like` | Setiap kelipatan 15 like memicu sorakan emas dan mengibarkan bendera kerajaan lebih kencang. |
| `share` & `join` | Menampilkan notifikasi siaran dan toast pada OBS Overlay. |

### Format Payload JSON Custom WebSocket
Jika menggunakan skrip bridge sendiri, kirim payload JSON dengan struktur berikut:

```json
{ "type": "comment", "uniqueId": "budi_99", "comment": "Mau masuk ke pasar kota!", "profilePictureUrl": "https://..." }
{ "type": "gift", "uniqueId": "sultan_id", "giftName": "Perfume", "coins": 20, "repeatCount": 1, "comment": "Titip pelicin ya bos" }
{ "type": "like", "uniqueId": "rina_live", "likeCount": 15, "totalLikeCount": 120 }
{ "type": "follow", "uniqueId": "warga_baru" }
{ "type": "share", "uniqueId": "pendukung_setia" }
{ "type": "join", "uniqueId": "tamu_senja" }
```

---

## Warkat Izin, Profil AI & Fallback Lokal

- **Warkat Izin Gerbang (`GatePermitCard`):** Ditampilkan sebagai gulungan perkamen di sisi kiri layar desktop (otomatis bergeser ke kanan atas jika **OBS Overlay** menempati kiri atas) dan sebagai bilah ringkas yang dapat diperluas di layar ponsel / Mode Potret `9:16`.
- **Komposisi Profil (`profileComposer.ts`):** Saat komentar masuk, klien memanggil `POST /api/visitor-profile` untuk merangkai peran, kepribadian, skrip respons, serta estimasi keputusan awal berdasarkan konteks komentar dan event kerajaan aktif.
- **Fallback Lokal:** Apabila mode AI disetel ke Lokal (`builtin`), `GEMINI_API_KEY` belum diisi, atau server mengalami timeout/limit, profil dan evaluasi keputusan langsung ditangani secara lokal (`composeLocalFallbackProfile` & `evaluateLocalRuleBasedVerdict`) tanpa memutus alur antrean.

---

## Mode Keputusan & Aturan Keras

Pengaturan **Mode Keputusan** tersedia di panel **Pengaturan**:

1. **`ai_full` (Mode AI Penuh):** Penjaga AI menentukan vonis (`APPROVE`, `REJECT`, atau `ARREST`) secara otomatis setelah interogasi singkat.
2. **`ai_veto` (AI + Veto Streamer 5 Detik):** AI memberikan usulan vonis beserta hitung mundur 5 detik. Streamer dapat menekan **Batalkan & Ubah** atau langsung menekan tombol `1` / `2` / `3` untuk memveto keputusan.
3. **`manual` (Kendali Penuh Streamer):** Penjaga menunggu keputusan penuh dari tombol di layar atau pintasan keyboard.

### Aturan Keras Moderasi
- **Ancaman Kerajaan (`kingdom_threat` / `severity >= 3`):** Selalu berujung **`ARREST`** (penjara 3D), baik di server maupun evaluasi lokal.
- **Upaya Suap (`bribery`):** Konsisten antara profil lokal dan penilai vonis lokal — suap nominal kecil bermuara ke **`REJECT`**, sedangkan nominal besar (`>= 50 koin` atau `>= Rp50.000` atau barang mewah seperti emas/berlian/peti) bermuara ke **`ARREST`**.
- **Upaya Manipulasi Prompt:** Komentar berisi prompt injection atau perintah palsu terdeteksi dan ditandai sebagai upaya manipulasi.

---

## Jalur Gift (Suap / VIP = Izin Masuk)

Saat toggle **Gift = Izin Masuk** aktif (default **ON**):

- **Suap (`coins < vipGiftThreshold`):** Penjaga berpura-pura menolak lalu meloloskan pengunjung dengan status **`APPROVE`** tanpa memanggil `/api/guard-verdict`, dicatat sebagai `Jalur Gift (suap)` di Riwayat Keputusan dan menampilkan lencana **`JALUR GIFT`** pada Warkat Izin.
- **VIP Pass (`coins >= vipGiftThreshold`):** Penjaga menyambut hormat, memajukan pengunjung ke depan antrean jika masih menunggu, dan langsung mengizinkan masuk (`Jalur Gift (VIP)`). Jika pengirim gift belum berada di gerbang/antrean, NPC VIP baru langsung dibuat.
- **Bantuan Hukum (`coins >= bailGiftThreshold` atau gift besar seperti Galaxy/Lion):** Tetap khusus membebaskan tahanan dari sel 3D.
- **Pengecualian Moderasi Wajib:**
  - Komentar berstatus `kingdom_threat` atau `severity >= 3` **tidak dapat** melewati Jalur Gift (penjaga menolak gift, NPC diproses normal ke `ARREST`, tercatat `"Gift tidak menembus moderasi"`).
  - Saat **Legalkan Bahasa Toxic** aktif, kata kasar/hinaan biasa **tidak menghalangi** Jalur Gift. Saat nonaktif, `vulgar_porn` dan `guard_insult` (`severity >= 2`) ikut memblokir Jalur Gift.
  - Toggle **Gift menembus moderasi** (default **OFF**) memungkinkan gift meloloskan komentar apa pun bila diaktifkan streamer.
- **Batas Kuota (`Maks jalur gift per 10 menit`):** Default `5` kali per 10 menit (`0` = tanpa batas) agar keputusan AI dan interaksi gerbang tetap seimbang saat banjir gift.
- **Rekap Sesi:** Memisahkan hitungan **Diputuskan AI** dan **Lewat Jalur Gift** (jumlah suap, jumlah VIP, total koin, dan gift yang ditolak moderasi).

---

## Event Kerajaan & Atmosfer 3D

Setiap 3 pengunjung yang diproses, sistem merotasi salah satu dari **6 Event Kerajaan** dengan transisi pencahayaan, kabut eksponensial (`lerp`), tiupan bendera, intensitas obor, serta isyarat audio khusus:

1. **Inspeksi Raja (`inspeksi_raja`):** Siang cerah; salah meloloskan pelanggar kena penalti Keamanan lebih berat (`-6`), tangkapan tepat memberi bonus (`+4`).
2. **Kabut Tebal (`kabut_tebal`):** Kabut pekat menyelimuti tembok gerbang secara mulus (kepadatan otomatis disesuaikan pada kualitas grafis rendah).
3. **Festival Kerajaan (`festival_kerajaan`):** Langit senja keemasan; keputusan adil mempercepat kenaikan Kepercayaan Rakyat (`+4`).
4. **Siaga Bandit (`serangan_bandit`):** Langit senja kelabu; menangkap pelanggar memberi bonus Keamanan (`+4`), meloloskan pelanggar kena penalti ekstra (`-5`).
5. **Kafilah Pedagang (`kunjungan_pedagang_kaya`):** Pagi cerah; meloloskan warga jujur memberi bonus Kepercayaan (`+3`), salah menolak warga jujur merugi lebih besar (`-4`).
6. **Malam Tanpa Bulan (`malam_tanpa_bulan`):** Suasana malam temaram dengan jendela menyala dan obor terang; penangkapan tepat di pos jaga memberi bonus Keamanan (`+3`) dan Kepercayaan (`+2`).

---

## Pengaturan Bahasa & Moderasi (`toxicLegalized` & `censorSpeech`)

- **Legalkan Bahasa Toxic (`toxicLegalized`, default ON):** NPC dan Penjaga AI diizinkan melontarkan umpatan/roasting santai secara natural. Ucapan kasar atau hinaan ke penjaga (`guard_insult` / `profanity`) **tidak otomatis berujung `ARREST`** — hanya memengaruhi nada penjaga dan menambah sedikit kecurigaan (`+10`). Bila dimatikan (`false`), hinaan ke penjaga kembali berstatus `ARREST` dan kata vulgar menjadi `REJECT`.
- **Sensor Kata Kasar (`censorSpeech`, default OFF):** Jika dimatikan, teks di dialog/warkat dan audio TTS dibacakan penuh apa adanya tanpa disensor `***`. Jika diaktifkan, kata kasar disamarkan pada tampilan teks.

---

## Endpoint API Server & Skema Data

### 1. `GET /api/health`
Mengembalikan status kesiapan server dan konfigurasi Gemini AI.

### 2. `POST /api/visitor-profile`
- **Request JSON:**
  ```json
  {
    "username": "budi_99",
    "comment": "Permisi bang, mau dagang rempah",
    "moderation": { "flagged": false, "violationType": "none", "banterTone": "none", "severity": 0 },
    "activeEvent": { "id": "festival_kerajaan", "title": "Festival Kerajaan", "description": "..." },
    "recentRoles": ["Kurir Surat", "Pandai Besi"],
    "toxicLegalized": true,
    "censorSpeech": false,
    "aiSettings": { "model": "gemini-2.5-flash", "temperature": 0.9, "timeoutMs": 9000, "maxRetries": 1, "mode": "gemini" }
  }
  ```
- **Response JSON (`200`):**
  ```json
  {
    "profile": {
      "requestedRole": "Pedagang Rempah",
      "trueOrigin": "Kampung Selatan",
      "truePurpose": "Berjualan rempah di pasar kota",
      "hasViolation": false,
      "violationSeverity": "none",
      "personality": "sopan",
      "bagItems": [],
      "hiddenEvidence": [],
      "expectedDecision": "APPROVE",
      "expectedReason": "Masuk aja bang, jualan yang laris!",
      "responseScripts": {
        "greeting": "...",
        "purpose": "...",
        "origin": "...",
        "baggage": "",
        "documents": "",
        "followUp": "...",
        "confrontation": "..."
      }
    },
    "source": "ai",
    "modelUsed": "gemini-2.5-flash"
  }
  ```

### 3. `POST /api/guard-verdict`
- **Request JSON:**
  ```json
  {
    "username": "budi_99",
    "comment": "Permisi bang, mau dagang rempah",
    "requestedRole": "Pedagang Rempah",
    "dialogueSummary": [{ "speaker": "NPC", "text": "..." }],
    "discoveredEvidence": [],
    "detectedContradictions": [],
    "moderation": { "flagged": false, "violationType": "none", "banterTone": "none", "severity": 0 },
    "personality": "sopan",
    "toxicLegalized": true,
    "censorSpeech": false,
    "activeEvent": { "id": "festival_kerajaan", "title": "Festival Kerajaan", "description": "..." },
    "reputation": { "security": 75, "trust": 75 },
    "aiSettings": { "model": "gemini-2.5-flash", "temperature": 0.9, "timeoutMs": 9000, "maxRetries": 1, "mode": "gemini" }
  }
  ```
- **Response JSON (`200`):**
  ```json
  {
    "verdict": {
      "decision": "APPROVE",
      "reason": "Oke deh, muka lu keliatan jujur, sono masuk pasar!",
      "confidence": 0.91,
      "suspicion": 18,
      "requestedRole": "Pedagang Rempah",
      "manipulationAttemptDetected": false
    },
    "source": "ai",
    "modelUsed": "gemini-2.5-flash"
  }
  ```

### 4. `POST /api/guard-dialogue` & `POST /api/tts`
- `/api/guard-dialogue`: Menghasilkan dialog informal bahasa Indonesia untuk Penjaga selama fase sambutan, interogasi, reaksi toxic, maupun pengucapan vonis.
- `/api/tts`: Menghasilkan audio WAV dari suara karakter Gemini (`irina`, `putra`, `alqis`, `arunachalam`) dengan fallback otomatis ke Gemini Live audio dan sintesis browser bila diperlukan.

---

## Mode OBS & Mode Potret 9:16

- **Mode OBS:** Aktifkan melalui **Pengaturan → Mode OBS** untuk menyembunyikan toolbar kontrol serta menampilkan panel **Statistik Gerbang**, **Antrean Penonton**, dan **Notifikasi Event** pada salah satu dari 4 sudut (`top-left`, `top-right`, `bottom-left`, `bottom-right`) tanpa bertabrakan dengan Warkat Izin.
- **Mode Potret 9:16:** Mengubah kanvas panggung menjadi rasio vertikal `9:16` agar mudah di-capture langsung ke OBS untuk siaran TikTok LIVE portrait.

---

## Pintasan Keyboard & Pengujian Otomatis

### Pintasan Keyboard
| Tombol | Fungsi |
| --- | --- |
| `1` | **Approve** — Izinkan pengunjung masuk gerbang (atau veto menjadi Approve) |
| `2` | **Reject** — Tolak dan lempar pengunjung keluar tembok |
| `3` | **Penjara** — Tangkap pelanggar dan masukkan ke sel penjara 3D |
| `Spasi` | Lewati animasi ketik pada kotak dialog aktif |
| `H` | Buka/tutup bilah kontrol kamera dan tombol simulasi |
| `?` | Buka jendela bantuan pintasan |
| `Esc` | Tutup drawer, menu, atau jendela modal yang sedang aktif |

### Skrip Pengujian Otomatis
```bash
npx tsx scripts/test-profiles.ts
npx tsc --noEmit
npm run build
```

---

## Pemecahan Masalah (Troubleshooting)

- **AI selalu memakai mode fallback lokal:** Pastikan `.env` berisi `GEMINI_API_KEY` yang valid dan periksa `GET /api/health` (`aiConfigured: true`). Cek pula Pengaturan → Mode AI tidak disetel ke *Lokal*.
- **Suara AI tidak terdengar:** Klik area game sekali untuk membuka kunci audio browser, pastikan volume tidak 0, dan cek apakah kuota TTS harian habis (server otomatis beralih ke Gemini Live atau Browser Lokal).
- **Bridge TikTok LIVE gagal terhubung:** Pastikan akun TikTok target **sedang LIVE**, username diisi tanpa `@`, port `8080` tidak bentrok (`BRIDGE_PORT`), dan bridge dijalankan sebelum mengklik **Hubungkan LIVE** di dalam game.
- **FPS rendah atau WebGL error:** Turunkan **Kualitas Grafis** ke *Sedang* atau *Rendah* di Pengaturan, atau klik tombol **Turunkan** saat notifikasi FPS rendah muncul.
