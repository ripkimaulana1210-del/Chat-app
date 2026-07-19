const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { get, run } = require("../database/db");

function generateUserId() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let id = "ACE";
  for (let i = 0; i < 6; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

router.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "Username dan password wajib diisi" });
    }

    let userId = generateUserId();
    while (await get("SELECT id FROM users WHERE user_id = ?", [userId])) {
      userId = generateUserId();
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await run(
      "INSERT INTO users (username, user_id, password_hash) VALUES (?, ?, ?)",
      [username, userId, passwordHash]
    );

    const token = jwt.sign(
      { userId: result.lastID },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.status(201).json({
      token,
      user: { id: result.lastID, username, user_id: userId },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal registrasi" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { user_id, password } = req.body;
    if (!user_id || !password) {
      return res.status(400).json({ error: "User ID dan password wajib diisi" });
    }

    const user = await get("SELECT * FROM users WHERE user_id = ?", [user_id.toUpperCase()]);
    if (!user) {
      return res.status(401).json({ error: "User tidak ditemukan" });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: "Password salah" });
    }

    const token = jwt.sign(
      { userId: user.id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        user_id: user.user_id,
        avatar: user.avatar,
        status: user.status,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal login" });
  }
});

router.get("/me", async (req, res) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Token tidak ditemukan" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await get(
      "SELECT id, username, user_id, avatar, status, last_seen FROM users WHERE id = ?",
      [decoded.userId]
    );
    if (!user) return res.status(404).json({ error: "User tidak ditemukan" });
    res.json({ user });
  } catch (err) {
    res.status(401).json({ error: "Token tidak valid" });
  }
});

module.exports = router;
