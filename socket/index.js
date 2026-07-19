const jwt = require("jsonwebtoken");
const { run, get, all } = require("../database/db");

const onlineUsers = new Map();
let ioInstance = null;

function setOnline(userId, socketId) {
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
  onlineUsers.get(userId).add(socketId);
}
function setOffline(userId, socketId) {
  const set = onlineUsers.get(userId);
  if (set) {
    set.delete(socketId);
    if (set.size === 0) onlineUsers.delete(userId);
  }
}
function isOnline(userId) {
  return onlineUsers.has(userId) && onlineUsers.get(userId).size > 0;
}

function initSocket(io) {
  ioInstance = io;
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error("Token tidak ditemukan"));
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.userId;
      next();
    } catch (err) {
      next(new Error("Token tidak valid"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.userId;
    setOnline(userId, socket.id);
    socket.join("user_" + userId);
    console.log(`User ${userId} connected (${socket.id})`);

    (async () => {
      try {
        const friends = await all("SELECT friend_id FROM friends WHERE user_id = ?", [userId]);
        socket.friendIds = friends.map((f) => f.friend_id);
        socket.friendIds.forEach((fid) => {
          const target = onlineUsers.get(fid);
          if (target && target.size > 0) {
            socket.emit("presence", { userId: fid, online: true });
          }
        });
        const groups = await all("SELECT group_id FROM group_members WHERE user_id = ?", [userId]);
        groups.forEach((g) => socket.join("group_" + g.group_id));
      } catch (e) { console.error(e); }
    })();

    socket.on("request_presence", ({ userId: targetId }) => {
      const targetOnline = isOnline(parseInt(targetId, 10));
      socket.emit("presence", { userId: parseInt(targetId, 10), online: targetOnline });
    });

    run("UPDATE users SET last_seen = strftime('%s','now') WHERE id = ?", [userId]);

    socket.on("private_message", async (data) => {
      try {
        const { receiverId, text, mediaPath, mediaType } = data;
        if (text && text.length > 4000) return;
        if (!text && !mediaPath) return;
        const receiverIdNum = parseInt(receiverId, 10);

        const result = await run(
          `INSERT INTO messages (sender_id, receiver_id, text, media_path, media_type)
           VALUES (?, ?, ?, ?, ?)`,
          [userId, receiverIdNum, text || null, mediaPath || null, mediaType || null]
        );

        const msg = await get(
          `SELECT id, sender_id, receiver_id, text, media_path, media_type, is_read, created_at
           FROM messages WHERE id = ?`,
          [result.lastID]
        );

        io.to("user_" + userId).to("user_" + receiverIdNum).emit("private_message", msg);
        io.to("user_" + receiverIdNum).emit("new_message", { senderId: userId, message: msg });
      } catch (err) {
        console.error(err);
      }
    });

    socket.on("typing", (data) => {
      const { receiverId, isTyping } = data;
      io.to("user_" + receiverId).emit("typing", {
        senderId: userId,
        isTyping,
      });
    });

    socket.on("message_read", async (data) => {
      try {
        const { senderId } = data;
        await run(
          "UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0",
          [senderId, userId]
        );
        io.to("user_" + senderId).emit("message_read", { readerId: userId });
        io.to("user_" + senderId).emit("unread_update", { friendId: userId, unread: 0 });
      } catch (err) {
        console.error(err);
      }
    });

    socket.on("disconnect", () => {
      setOffline(userId, socket.id);
      if (!isOnline(userId)) {
        if (socket.friendIds) {
          socket.friendIds.forEach((fid) => {
            if (!isOnline(fid)) io.to("user_" + fid).emit("presence", { userId, online: false });
          });
        } else {
          io.emit("presence", { userId, online: false });
        }
      }
      console.log(`User ${userId} disconnected`);
    });

    socket.on("group_message", async (data) => {
      try {
        const { groupId, text, mediaPath, mediaType } = data;
        const groupIdNum = parseInt(groupId, 10);
        const member = await get("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [groupIdNum, userId]);
        if (!member) return;
        const result = await run(
          `INSERT INTO group_messages (group_id, sender_id, text, media_path, media_type)
           VALUES (?, ?, ?, ?, ?)`,
          [groupIdNum, userId, text || null, mediaPath || null, mediaType || null]
        );
        const msg = await get(
          "SELECT id, group_id, sender_id, text, media_path, media_type, created_at FROM group_messages WHERE id = ?",
          [result.lastID]
        );
        io.to("group_" + groupIdNum).emit("group_message", msg);
      } catch (err) {
        console.error(err);
      }
    });
  });

  setInterval(() => {
    if (!ioInstance) return;
  }, 60000);
}

function emitMessage(msg) {
  if (!ioInstance) return;
  ioInstance
    .to("user_" + msg.sender_id)
    .to("user_" + msg.receiver_id)
    .emit("private_message", msg);
  ioInstance.to("user_" + msg.receiver_id).emit("new_message", { senderId: msg.sender_id, message: msg });
}

function emitToUser(userId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to("user_" + userId).emit(event, payload);
}

module.exports = { initSocket, onlineUsers, emitMessage, emitToUser };
