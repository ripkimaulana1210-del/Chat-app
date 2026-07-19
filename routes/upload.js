const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const authMiddleware = require("../middleware/auth");
const { run, get } = require("../database/db");
const { emitMessage } = require("../socket");

async function assertFriend(userId, friendId) {
  const row = await get(
    "SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?",
    [userId, friendId]
  );
  if (!row) throw new Error("Bukan teman");
}

const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".bin";
    cb(null, Date.now() + "-" + Math.round(Math.random() * 1e9) + ext);
  },
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.use(authMiddleware);
router.use(express.static(uploadDir));

router.post("/upload", upload.single("media"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "Tidak ada file" });
    const { receiverId, text } = req.body;
    if (!receiverId) return res.status(400).json({ error: "Receiver wajib diisi" });
    const receiverIdNum = parseInt(receiverId, 10);
    await assertFriend(req.userId, receiverIdNum);
    const mediaType = req.file.mimetype.startsWith("image/") ? "image" : "file";
    const result = await run(
      "INSERT INTO messages (sender_id, receiver_id, text, media_path, media_type) VALUES (?, ?, ?, ?, ?)",
      [req.userId, receiverIdNum, text || null, "/uploads/" + req.file.filename, mediaType]
    );
    const msg = await get(
      "SELECT id, sender_id, receiver_id, text, media_path, media_type, is_read, created_at FROM messages WHERE id = ?",
      [result.lastID]
    );
    emitMessage(msg);
    res.status(201).json({ message: msg });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal upload" });
  }
});

module.exports = router;
