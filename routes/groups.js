const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const { get, all, run } = require("../database/db");

router.use(authMiddleware);

router.post("/create", async (req, res) => {
  try {
    const { name, memberIds } = req.body;
    if (!name) return res.status(400).json({ error: "Nama grup wajib diisi" });
    const result = await run("INSERT INTO groups (name, creator_id) VALUES (?, ?)", [name, req.userId]);
    const groupId = result.lastID;
    await run("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)", [groupId, req.userId]);
    const ids = Array.isArray(memberIds) ? memberIds.map(Number) : [];
    for (const mid of ids) {
      if (mid && mid !== req.userId) {
        await run("INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)", [groupId, mid]);
      }
    }
    res.status(201).json({ group: { id: groupId, name, creator_id: req.userId } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal membuat grup" });
  }
});

router.get("/", async (req, res) => {
  try {
    const groups = await all(
      `SELECT g.id, g.name, g.creator_id,
              (SELECT text FROM group_messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM group_messages WHERE group_id = g.id ORDER BY created_at DESC LIMIT 1) AS last_time
       FROM groups g
       JOIN group_members gm ON gm.group_id = g.id
       WHERE gm.user_id = ?
       ORDER BY last_time DESC`,
      [req.userId]
    );
    res.json({ groups });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mengambil grup" });
  }
});

router.get("/:groupId/messages", async (req, res) => {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const member = await get("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [groupId, req.userId]);
    if (!member) return res.status(403).json({ error: "Bukan anggota grup" });
    const msgs = await all(
      "SELECT id, group_id, sender_id, text, media_path, media_type, created_at FROM group_messages WHERE group_id = ? ORDER BY id ASC",
      [groupId]
    );
    res.json({ messages: msgs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mengambil pesan grup" });
  }
});

module.exports = router;
