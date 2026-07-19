const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const { get, run, all } = require("../database/db");

router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const friends = await all(
      `SELECT u.id, u.username, u.user_id, u.avatar, u.status, u.last_seen,
              (SELECT text FROM messages
               WHERE (sender_id = u.id AND receiver_id = ?)
                  OR (sender_id = ? AND receiver_id = u.id)
               ORDER BY created_at DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM messages
               WHERE (sender_id = u.id AND receiver_id = ?)
                  OR (sender_id = ? AND receiver_id = u.id)
               ORDER BY created_at DESC LIMIT 1) AS last_time,
              (SELECT COUNT(*) FROM messages
               WHERE sender_id = u.id AND receiver_id = ? AND is_read = 0) AS unread
       FROM friends f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ?
       ORDER BY last_time DESC`,
      [req.userId, req.userId, req.userId, req.userId, req.userId, req.userId]
    );
    friends.forEach((f) => {
      if (f.last_seen) f.last_seen = Math.floor(new Date(f.last_seen.replace(" ", "T") + "Z").getTime() / 1000);
    });
    res.json({ friends });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mengambil daftar teman" });
  }
});

router.post("/add", async (req, res) => {
  try {
    const { user_id } = req.body;
    if (!user_id) {
      return res.status(400).json({ error: "User ID wajib diisi" });
    }

    const target = await get("SELECT * FROM users WHERE user_id = ?", [
      user_id.toUpperCase(),
    ]);
    if (!target) {
      return res.status(404).json({ error: "User tidak ditemukan" });
    }
    if (target.id === req.userId) {
      return res.status(400).json({ error: "Tidak bisa menambahkan diri sendiri" });
    }

    const existing = await get(
      "SELECT * FROM friends WHERE user_id = ? AND friend_id = ?",
      [req.userId, target.id]
    );
    if (existing) {
      return res.status(400).json({ error: "Sudah menjadi teman" });
    }

    await run("INSERT INTO friends (user_id, friend_id) VALUES (?, ?)", [
      req.userId,
      target.id,
    ]);
    await run("INSERT INTO friends (user_id, friend_id) VALUES (?, ?)", [
      target.id,
      req.userId,
    ]);

    res.status(201).json({
      friend: {
        id: target.id,
        username: target.username,
        user_id: target.user_id,
        avatar: target.avatar,
        status: target.status,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal menambah teman" });
  }
});

router.get("/search/:user_id", async (req, res) => {
  try {
    const target = await get(
      "SELECT id, username, user_id, avatar, status FROM users WHERE user_id = ?",
      [req.params.user_id.toUpperCase()]
    );
    if (!target) {
      return res.status(404).json({ error: "User tidak ditemukan" });
    }
    res.json({ user: target });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mencari user" });
  }
});

module.exports = router;
