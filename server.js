const express = require("express");
const http = require("http");
const cors = require("cors");
const dotenv = require("dotenv");
const { Server } = require("socket.io");

const authRoutes = require("./routes/auth");
const friendRoutes = require("./routes/friends");
const friendRequestRoutes = require("./routes/friendRequests");
const conversationRoutes = require("./routes/conversations");
const messageRoutes = require("./routes/messages");
const groupRoutes = require("./routes/groups");
const notificationRoutes = require("./routes/notifications");
const userRoutes = require("./routes/users");
const searchRoutes = require("./routes/search");
const uploadRoutes = require("./routes/upload");

const { initSocket } = require("./socket");
const emit = require("./socket/emit");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use("/uploads", express.static("uploads"));

app.use("/api/auth", authRoutes);
app.use("/api/friends", friendRoutes);
app.use("/api/friend-requests", friendRequestRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/users", userRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/upload", uploadRoutes);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.get("/", (req, res) => res.redirect("/index.html"));

/* ---- Wire socket emit helper into controllers ---- */
initSocket(io);
const socketEmit = {
  toUser: emit.toUser,
  toConversation: emit.toConversation,
  toSocketRoom: emit.toSocketRoom,
};
require("./controllers/friendRequest.controller").setEmitter(socketEmit);
require("./controllers/message.controller").setEmitter(socketEmit);
require("./controllers/upload.controller").setEmitter(socketEmit);
require("./controllers/group.controller").setEmitter(socketEmit);

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
