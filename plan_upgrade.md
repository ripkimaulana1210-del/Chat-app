# Plan Upgrade — Ace Chat

Dokumen ini berisi hasil pemeriksaan seluruh file (bug ditemukan + perbaikan)
serta rekomendasi upgrade selanjutnya. Diperbarui setelah audit kode penuh.

---

## 🐞 Bug Ditemukan & Status

| # | File | Masalah | Status |
|---|------|---------|--------|
| B1 | `server.js` | File hasil upload (`/uploads/...`) tidak ter-serve → 404 | ✅ FIXED |
| B2 | `public/js/home.js` | Avatar online masih hijau, tidak konsisten tema | ✅ FIXED |
| B3 | `public/js/chat.js` | Timestamp lokal dianggap UTC → meleset | ✅ FIXED |
| B4 | `routes/upload.js` | Tidak validasi receiver adalah teman | ✅ FIXED |
| B5 | `public/js/chat.js` | `peerId` dead code | ✅ Dibersihkan |
| B6 | `public/js/home.js` | Badge unread tidak realtime | ✅ FIXED (U3) |
| B7 | `socket/index.js` | Presence broadcast global | ✅ FIXED (U2) |
| B8 | `database/db.js` | `created_at` DATETIME lokal | ✅ FIXED (U1) |

---

## ✅ Yang Sudah Diimplementasikan (hasil upgrade)

### Fondasi & Kualitas
- **U1** ✅ Timestamp Unix epoch (`created_at INTEGER`, `strftime('%s','now')`) —
  frontend parse via `new Date(epoch*1000)`. Aman timezone.
- **U2** ✅ Presence efisien — hanya ke room teman (`user_X`), bukan broadcast global.
- **U3** ✅ Real-time unread badge — event `new_message` + `unread_update` ke `home.js`.
- **U4** ✅ Optimistic UI — pesan tampil langsung di sender (tmp id) sebelum event balik.
- **U13** ✅ Validasi input — batas 4000 char & pesan kosong di socket; cek teman di upload.
- **U14** ✅ Pencarian pesan — `GET /api/search?q=&friendId=`.

### Fitur WhatsApp-like
- **U6** ✅ Edit/delete pesan — `PATCH/DELETE /api/messages/:fid/:mid`, kolom `edited`/`deleted`,
  event socket `message_edited`/`message_deleted`, tombol ✎/🗑 di bubble.
- **U7** ✅ Pagination — `GET /api/messages/:fid?before=<id>&limit=30` (default 30).
- **U8** ✅ Last-seen persisten — `last_seen INTEGER epoch`, update saat connect/disconnect.
- **U9** ✅ Indikator kirim vs baca — centang ✓ (terkirim) / ✓✓ biru (terbaca), akurat multi-device.

### Advanced
- **U11** ✅ Group chat — tabel `groups`, `group_members`, `group_messages`;
  `POST /api/groups/create`, `GET /api/groups`, `GET /api/groups/:id/messages`;
  socket `group_message` + room `group_X`.

### Belum Dikerjakan
- **U5** 📋 Offline queue (simpan antrian kirim saat socket putus) — *belum*.
- **U10** 📋 Forward & reply pesan — *belum*.
- **U12** 📋 Notifikasi browser (Web Push) — *belum*.
- **U15** 📋 Deployment (PM2/Docker/HTTPS) — *belum*.

---

## 📌 Catatan Verifikasi
- Semua file lolos `node --check` (server, socket, routes, db, semua js frontend).
- **Tidak bisa dijalankan live di environment ini** (background process dibunuh saat
  tool call selesai). Jalankan `npm start` di terminal lokal untuk verifikasi penuh.

## Lisensi
ISC
