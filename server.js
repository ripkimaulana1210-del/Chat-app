const express = require("express");
const http = require("http");
const cors = require("cors");
const dotenv = require("dotenv");
const { Server } = require("socket.io");

dotenv.config();

const authRoutes = require("./routes/auth");
const friendRoutes = require("./routes/friends");
const messageRoutes = require("./routes/messages");
const uploadRoutes = require("./routes/upload");
const groupRoutes = require("./routes/groups");
const { initSocket } = require("./socket");
const { all } = require("./database/db");
const authMiddleware = require("./middleware/auth");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use("/uploads", express.static("uploads"));

app.use("/api/auth", authRoutes);
app.use("/api/friends", friendRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/groups", groupRoutes);

// U14: pencarian pesan dalam percakapan 1-1
app.get("/api/search", authMiddleware, async (req, res) => {
  try {
    const q = req.query.q || "";
    const friendId = parseInt(req.query.friendId, 10);
    if (!friendId) return res.status(400).json({ error: "friendId wajib" });
    const rows = await all(
      `SELECT id, sender_id, receiver_id, text, created_at FROM messages
       WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
         AND text LIKE ? ORDER BY created_at DESC LIMIT 50`,
      [req.userId, friendId, friendId, req.userId, "%" + q + "%"]
    );
    res.json({ results: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal mencari" });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/", (req, res) => {
  res.redirect("/index.html");
});

initSocket(io);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
