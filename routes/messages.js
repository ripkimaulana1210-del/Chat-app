const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const db = require("../database/db");
const { get, all, run } = db;
const { emitToUser } = require("../socket");

router.use(authMiddleware);

async function assertFriend(userId, friendId) {
  const row = await get(
    "SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?",
    [userId, friendId]
  );
  if (!row) throw new Error("Bukan teman");
}

router.get("/:friendId", async (req, res) => {
  try {
    const friendId = parseInt(req.params.friendId, 10);
    const friend = await get(
      "SELECT id, username, user_id, avatar, status, last_seen FROM users WHERE id = ?",
      [friendId]
    );
    if (!friend) {
      return res.status(404).json({ error: "Teman tidak ditemukan" });
    }

    try { await assertFriend(req.userId, friendId); }
    catch { return res.status(403).json({ error: "Bukan teman" }); }

    const limit = parseInt(req.query.limit, 10) || 30;
    const before = req.query.before ? parseInt(req.query.before, 10) : null;
    const params = [req.userId, friendId, friendId, req.userId];
    let sql = `
      SELECT id, sender_id, receiver_id, text, media_path, media_type, is_read, created_at
      FROM messages
      WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))`;
    if (before) { sql += " AND id < ?"; params.push(before); }
    sql += " ORDER BY id DESC LIMIT ?";
    params.push(limit);

    const rows = await all(sql, params);
    const messages = rows.reverse();

    await run(
      "UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0",
      [friendId, req.userId]
    );

    res.json({ friend, messages, hasMore: rows.length === limit });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mengambil pesan" });
  }
});

router.patch("/:friendId/:messageId", async (req, res) => {
  try {
    const messageId = parseInt(req.params.messageId, 10);
    const msg = await get("SELECT * FROM messages WHERE id = ?", [messageId]);
    if (!msg) return res.status(404).json({ error: "Pesan tidak ditemukan" });
    if (msg.sender_id !== req.userId) return res.status(403).json({ error: "Bukan pesan Anda" });
    if (req.body.text !== undefined) {
      await run("UPDATE messages SET text = ?, edited = 1 WHERE id = ?", [req.body.text, messageId]);
    }
    const updated = await get("SELECT * FROM messages WHERE id = ?", [messageId]);
    emitToUser(updated.receiver_id, "message_edited", { messageId, senderId: req.userId, text: req.body.text });
    emitToUser(req.userId, "message_edited", { messageId, senderId: req.userId, text: req.body.text });
    res.json({ message: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal edit pesan" });
  }
});

router.delete("/:friendId/:messageId", async (req, res) => {
  try {
    const messageId = parseInt(req.params.messageId, 10);
    const msg = await get("SELECT * FROM messages WHERE id = ?", [messageId]);
    if (!msg) return res.status(404).json({ error: "Pesan tidak ditemukan" });
    if (msg.sender_id !== req.userId) return res.status(403).json({ error: "Bukan pesan Anda" });
    await run("UPDATE messages SET text = NULL, deleted = 1, media_path = NULL, media_type = NULL WHERE id = ?", [messageId]);
    const row = await get("SELECT sender_id, receiver_id FROM messages WHERE id = ?", [messageId]);
    emitToUser(row.receiver_id, "message_deleted", { messageId });
    emitToUser(row.sender_id, "message_deleted", { messageId });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal hapus pesan" });
  }
});

module.exports = router;
