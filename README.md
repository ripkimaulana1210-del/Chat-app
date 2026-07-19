# Ace Chat

Aplikasi messenger modern realtime terinspirasi WhatsApp, Telegram, Discord & Messenger.
Dibangun dengan **Node.js**, **Express**, **Socket.IO**, **SQLite**, **HTML5/CSS3/Vanilla JS** (tanpa framework UI).

## Fitur Utama

- **Autentikasi** JWT + bcrypt (register / login)
- **User ID unik** otomatis (`ACE######`) untuk menambah teman
- **Friend Request Flow**: cari → preview → kirim → terima/tolak → otomatis jadi teman + buat ruang chat
- **Home Hub**: profil, avatar, online status, search, notifikasi, settings, FAB, chat list, friend list, friend requests, online friends, favorit, recent chats, story/status, bottom nav, typing indicator, unread badge, last message, read receipts, online indicator
- **Chat realtime**: private & grup, typing, read receipts, delivered, online/last-seen, emoji, gambar, file, video
- **Grup**: buat grup, tambah/keluarkan anggota, deskripsi, avatar
- **Profil**: edit nama/status/avatar, salin User ID, QR (visual), logout
- **Notifikasi**: permintaan pertemanan, pesan, undangan grup
- **UI**: modern, rounded, animasi, ripple, skeleton loading, dark mode, mobile-first

## Struktur Project (Express MVC)

```
chat-app/
├── server.js                     # Entry: Express + Socket.IO + mount routes
├── .env                          # PORT, JWT_SECRET, DB_PATH
├── database/
│   └── db.js                     # SQLite + schema (FK)
├── models/                       # Data access layer
│   ├── user.model.js
│   ├── friend.model.js
│   ├── friendRequest.model.js
│   ├── conversation.model.js
│   ├── message.model.js
│   ├── notification.model.js
│   └── group.model.js
├── controllers/                  # Business logic
│   ├── auth.controller.js
│   ├── user.controller.js
│   ├── friend.controller.js
│   ├── friendRequest.controller.js
│   ├── conversation.controller.js
│   ├── message.controller.js
│   ├── group.controller.js
│   ├── notification.controller.js
│   ├── search.controller.js
│   └── upload.controller.js
├── routes/                       # Thin routers (MVC)
│   ├── auth.js  users.js  friends.js  friendRequests.js
│   ├── conversations.js  messages.js  groups.js
│   ├── notifications.js  search.js  upload.js
├── middlewares/
│   ├── auth.js                   # JWT validator (REST)
│   ├── validate.js               # sanitasi input (XSS-safe, SQL-injection via parameterized)
│   └── upload.js                 # multer config
├── socket/
│   ├── index.js                  # Socket.IO orchestrator + auth
│   └── emit.js                   # emit helper (toUser / toConversation)
├── public/
│   ├── index.html  home.html  chat.html
│   ├── addfriend.html  profile.html
│   ├── friends.html  groups.html  notifications.html
│   ├── css/  (app.css + per-page)
│   └── js/   (app.js + per-page + qr.js)
└── uploads/                      # media hasil upload
```

## Database (SQLite, foreign keys ON)

`users`, `friends`, `friend_requests`, `conversations`, `conversation_members`,
`messages`, `groups`, `group_members`, `notifications`.

- Percakapan 1-1 & grup disatukan ke `conversations` (type `private`/`group`) +
  `conversation_members` + `messages(conversation_id, ...)`.
- `friend_requests` menyimpan status `pending/accepted/rejected/cancelled`.
- `notifications` mencatat friend_request, friend_accepted, group_invite, message.

## Cara Menjalankan

```bash
cd chat-app
npm install
npm start
# buka http://localhost:3000
```

1. Buka `http://localhost:3000` → Daftar (isi nama & password) → dapat **User ID**.
2. Bagikan User ID ke teman, atau tambahkan lewat **Tambah Teman** (`addfriend.html`).
3. Cari User ID → lihat preview → **Kirim Permintaan**.
4. Penerima membuka **Notifikasi / Permintaan** → **Terima**.
5. Otomatis tercipta ruang chat → klik untuk mulai mengobrol.
6. Profil: edit nama/status/avatar, salin User ID, lihat QR, logout.

## REST API

Semua endpoint (kecuali `/api/auth/register` & `/api/auth/login`) butuh header:
`Authorization: Bearer <token>`.

| Method | Path | Keterangan |
|--------|------|------------|
| POST | `/api/auth/register` | Daftar |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Profil saya |
| GET/PUT | `/api/users/me` | Lihat/update profil |
| POST | `/api/users/me/avatar` | Upload avatar (multipart) |
| GET | `/api/users/search` | Cari user (nama/id) |
| GET | `/api/friends` | Daftar teman |
| GET | `/api/friends/favorites` | Teman favorit |
| GET | `/api/friends/online` | Teman online |
| PUT | `/api/friends/:id/favorite` | Toggle favorit |
| DELETE | `/api/friends/:id` | Hapus teman |
| GET | `/api/friend-requests/search/:id` | Cari + relasi |
| POST | `/api/friend-requests/send` | Kirim permintaan |
| GET | `/api/friend-requests/incoming` | Permintaan masuk |
| GET | `/api/friend-requests/outgoing` | Permintaan terkirim |
| POST | `/api/friend-requests/:id/respond` | Terima/tolak |
| DELETE | `/api/friend-requests/:id/cancel` | Batalkan |
| GET | `/api/conversations` | Daftar percakapan |
| GET/POST | `/api/conversations/group` | Percakapan grup baru |
| GET | `/api/conversations/:id` | Detail percakapan |
| GET | `/api/messages/:id` | Riwayat pesan |
| POST | `/api/messages/:id/read` | Tandai dibaca |
| PATCH/DELETE | `/api/messages/:id/:msgId` | Edit/hapus pesan |
| GET/POST | `/api/groups` | List/buat grup |
| GET/PUT/DELETE | `/api/groups/:id` | Detail/edit/hapus grup |
| POST/DELETE | `/api/groups/:id/members[/:uid]` | Add/kick anggota |
| GET | `/api/notifications` | List notifikasi |
| POST | `/api/notifications/read-all` | Tandai semua dibaca |
| POST | `/api/notifications/:id/read` | Tandai dibaca |
| GET | `/api/search?q=` | Cari teman/chat/grup |
| POST | `/api/upload/media` | Upload media ke percakapan |

### Socket.IO Events

- Client → Server: `send_message` `{conversationId,text,mediaPath,mediaType}`, `typing`, `mark_read`, `join_conversation`, `request_presence`
- Server → Client: `new_message`, `typing`, `read_receipt`, `messages_delivered`, `presence`, `friend_request_received`, `friend_request_accepted`, `friend_request_cancelled`, `group_invite`, `notification_count`, `message_edited`, `message_deleted`

Socket terhubung dengan `io({ auth: { token } })`. Room: `user_<id>`, `conversation_<id>`.

## Keamanan

- Password di-hash bcrypt.
- JWT untuk autentikasi REST & Socket.
- Input divalidasi & disanitasi (`middleware/validate.js`); query selalu parameterized (SQL-injection safe); output di-escape (XSS-safe).
- Upload dibatasi 15 MB (hanya melalui endpoint terautentikasi & member percakapan).
- **Ganti `JWT_SECRET` di `.env` sebelum production.**

## Lisensi

ISC
