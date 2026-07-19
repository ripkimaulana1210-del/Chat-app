# Ace Chat

Aplikasi chat realtime ala WhatsApp dibangun dengan **Node.js**, **Express**, **Socket.IO**, dan **SQLite**.

## Fitur

- Autentikasi (register / login) dengan JWT + password hashing (bcrypt)
- User ID unik otomatis (format `ACE######`) untuk menambah teman
- Daftar teman dengan preview pesan terakhir & badge unread
- Chat 1-1 realtime via Socket.IO (private room per user)
- Typing indicator & read receipt
- Upload media (gambar/file, max 10 MB) via multer
- Halaman profil dengan tombol salin User ID
- Presence (online / offline)

## Struktur Project

```
chat-app/
├── server.js              # Entry point: Express + Socket.IO + mount routes
├── .env                   # PORT, JWT_SECRET, DB_PATH
├── database/
│   └── db.js              # Koneksi SQLite + schema (users, friends, messages)
├── routes/
│   ├── auth.js            # /api/auth  -> register, login, me
│   ├── friends.js         # /api/friends -> list, add, search
│   ├── messages.js        # /api/messages/:friendId -> history
│   └── upload.js          # /api/upload -> upload media
├── socket/
│   └── index.js           # Handler Socket.IO (auth, private msg, typing, read, presence)
├── middleware/
│   └── auth.js            # Validasi JWT untuk REST API
├── public/
│   ├── index.html         # Halaman utama (login/daftar terpadu)
│   ├── home.html          # Daftar chat
│   ├── chat.html          # Room chat 1-1
│   ├── profile.html       # Profil + salin User ID
│   ├── addfriend.html     # Tambah teman
│   ├── css/               # style, home, chat, profile, addfriend
│   └── js/                # auth, home, chat, profile, addfriend
└── uploads/               # File media hasil upload
```

## Cara Menjalankan

```bash
cd chat-app
npm install
npm start
# buka http://localhost:3000
```

Cara pakai:
1. Buka `http://localhost:3000` → halaman utama (`index.html`).
2. Klik **Daftar**, isi nama & password → dapat User ID (mis. `ACE12AB34`).
3. Bagikan User ID ke teman, atau tambahkan lewat **Tambah Teman**.
4. Klik nama di daftar chat untuk mulai mengobrol.
5. Klik logo "Ace Chat" di atas untuk ke **Profil** & menyalin User ID.

## Endpoint API

| Method | Path | Keterangan |
|--------|------|------------|
| POST | `/api/auth/register` | Daftar (username, password) |
| POST | `/api/auth/login` | Login (user_id, password) |
| GET | `/api/auth/me` | Profil user (butuh token) |
| GET | `/api/friends` | Daftar teman (butuh token) |
| POST | `/api/friends/add` | Tambah teman (user_id) |
| GET | `/api/friends/search/:user_id` | Cari user |
| GET | `/api/messages/:friendId` | History chat 1-1 |
| POST | `/api/upload/upload` | Upload media (multipart) |

Semua endpoint `POST/GET` di atas (kecuali register/login) butuh header:
`Authorization: Bearer <token>`.

### Event Socket.IO
- `private_message` `{ receiverId, text, mediaPath?, mediaType? }`
- `typing` `{ receiverId, isTyping }`
- `message_read` `{ senderId }`
- `presence` `{ userId, online }` (broadcast)
- `private_message` / `typing` / `message_read` (diterima)

Socket terhubung dengan auth: `io({ auth: { token } })`.

## Keamanan

- Password di-hash dengan bcrypt.
- Token JWT untuk autentikasi REST & Socket.
- File upload dibatasi 10 MB.
- **Penting:** ganti `JWT_SECRET` di `.env` sebelum production.

---

## 🎨 Desain UI/UX

Tema **Biru & Putih** yang bersih dan profesional (inspirasi dari aplikasi chat modern).

| Elemen | Gaya |
|--------|------|
| Warna utama | Biru `#1e63d0` / `#2f80ed` (gradient) |
| Latar | Putih `#ffffff` & abu-terang `#f1f5f9` |
| Bubble saya | Gradient biru, teks putih |
| Bubble lawan | Putih, teks gelap |
| Avatar | Lingkaran biru dengan inisial |
| Aksen | Biru untuk tombol, badge, indikator online |

**File CSS:**
- `css/style.css` — halaman auth (login/daftar) + landing
- `css/home.css` — daftar chat
- `css/chat.css` — ruang chat (bubble, typing, composer)
- `css/profile.css` — profil & salin User ID
- `css/addfriend.css` — tambah teman

Desain responsif (max-width 480px) sehingga nyaman di mobile maupun desktop.

---

## 🚀 Cara Memulai Chat (Langkah demi Langkah)

1. Jalankan server: `npm start`, buka `http://localhost:3000`.
2. **Daftar** akun pertama (isi nama & password). Setelah daftar, **User ID**
   (mis. `ACE12AB34`) akan ditampilkan — **salin/share kan ke teman Anda**.
3. Teman Anda lakukan hal yang sama (daftar → dapat User ID sendiri).
4. Dari halaman utama, klik **(+)** → masukkan **User ID Anda** → **Cari** → **Tambah**.
   (cukup satu pihak yang add, relasi dibuat dua arah otomatis)
5. Setelah "✓ Ditambahkan", Anda otomatis kembali ke daftar chat.
6. Klik nama teman → ketik pesan → **Kirim**. Pesan muncul realtime di sisi penerima.
7. Untuk menyalin User ID sendiri kapan saja: klik logo **"Ace Chat"** (atas kiri)
   → halaman Profil → tombol **Salin** di samping User ID.

> ⚠️ Chat **hanya bisa berjalan jika server (`npm start`) sedang hidup** di terminal
> yang tetap terbuka. Jika server dimatikan/terminate, browser mendapat
> "connection refused" dan pesan tidak terkirim.

---

## ⚠️ Known Issues

- **Tidak bisa memulai chat** biasanya disebabkan oleh:
  1. Server tidak jalan (lihat catatan di atas).
  2. Belum saling add sebagai teman (harus add dulu lewat User ID).
  3. Membuka `chat.html` langsung tanpa `?friend=<id>` → otomatis redirect ke home.
- Multi-tab: tiap tab membuka socket sendiri (sudah didukung via `Set` per user).
- Presence masih menggunakan broadcast global sederhana; status awal diambil
  lewat event `request_presence` saat membuka chat.
- `GET /api/messages/:friendId` sudah divalidasi harus sesama teman (403 jika bukan).

---

## 📋 Plan Pengembangan (Roadmap)

Status: ✅ selesai · 🔄 berjalan · 📋 rencana · 🆕 belum mulai

### ✅ Fase 1 — Fondasi (SELESAI)
- [x] Setup Express + Socket.IO + SQLite (`database/db.js`)
- [x] Skema DB: `users`, `friends`, `messages`
- [x] Konfigurasi `.env` (PORT, JWT_SECRET, DB_PATH)
- [x] Refactor `server.js` (mount routes + socket)

### ✅ Fase 2 — Autentikasi & REST API (SELESAI)
- [x] `POST /api/auth/register` (bcrypt + JWT)
- [x] `POST /api/auth/login`
- [x] `GET /api/auth/me`
- [x] Middleware JWT (`middleware/auth.js`)
- [x] `GET/POST /api/friends` (list, add dua arah, search)
- [x] `GET /api/messages/:friendId` (history + validasi pertemanan)

### ✅ Fase 3 — Realtime Chat (SELESAI)
- [x] Auth socket via JWT, private room `user_<id>`
- [x] `private_message` (simpan DB + emit ke penerima)
- [x] `typing` indicator
- [x] `message_read` (read receipt centang ✓→✓✓ biru)
- [x] `presence` + `request_presence` (status online)
- [x] Multi-tab aman (`Map<userId, Set<socketId>>`)

### ✅ Fase 4 — Frontend Functional (SELESAI)
- [x] `index.html` sebagai halaman utama (login/daftar terpadu)
- [x] `home.html` — daftar chat + search + badge unread + avatar online
- [x] `chat.html` — bubble, date divider, typing, composer + attach
- [x] `profile.html` — salin User ID
- [x] `addfriend.html` — cari & tambah teman (auto-redirect ke home)
- [x] `js/auth.js` helper (`api`, `requireAuth`, `logout`)

### ✅ Fase 5 — Media & UI (SELESAI)
- [x] Upload media (`multer`, max 10 MB) + emit realtime
- [x] Redesign UI/UX tema **Biru & Putih** profesional (semua CSS)

---

### 📋 Fase 6 — Perbaikan Kualitas (RENCANA BERIKUTNYA)
Prioritas tinggi, berdasarkan review kode:
- [ ] **#1 Timestamp timezone** — `created_at` lokal SQLite dianggap UTC di JS → waktu meleset.
      Solusi: simpan Unix epoch (`strftime('%s','now')`) atau ISO 8601.
- [ ] **#2 Presence efisien** — ganti `io.emit` global → emit ke room teman (`user_X`).
- [ ] **#3 Real-time unread badge** — emit event `new_message` ke room penerima agar
      badge di home update tanpa reload.
- [ ] **#4 Offline queue** — simpan ke DB dulu sebelum emit; kirim ulang bila socket putus.

### 🆕 Fase 7 — Fitur WhatsApp-like (BELUM MULAI)
- [ ] Edit / delete pesan
- [ ] Pagination history (`?before=id&limit=30`)
- [ ] Last-seen persisten ("terakhir dilihat ...")
- [ ] Indikator "terkirim" vs "terbaca" akurat di multi-device

### 🆕 Fase 8 — Advanced (BELUM MULAI)
- [ ] Group chat (tabel `groups` + `group_members`, room `group_X`)
- [ ] Notifikasi browser saat tab background
- [ ] Rate limiting & validasi input server-side
- [ ] Pencarian pesan dalam percakapan
- [ ] Deployment (PM2 / Docker)

---

## Lisensi

ISC
