const jwt = require("jsonwebtoken");
const { run, get, all } = require("../database/db");
const emit = require("./emit");
const Message = require("../models/message.model");
const Conversation = require("../models/conversation.model");
const Notification = require("../models/notification.model");
const { escapeHtml } = require("../middleware/validate");

const onlineUsers = new Map(); // userId -> Set(socketId)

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

async function emitPresenceToFriends(userId, online) {
  try {
    const friends = await all("SELECT friend_id FROM friends WHERE user_id = ?", [userId]);
    friends.forEach((f) => {
      emit.toUser(f.friend_id, "presence", { userId, online });
    });
  } catch (e) { console.error(e); }
}

function registerHandlers(io) {
  io.on("connection", (socket) => {
    const userId = socket.userId;
    setOnline(userId, socket.id);
    socket.join("user_" + userId);

    (async () => {
      try {
        const friends = await all("SELECT friend_id FROM friends WHERE user_id = ?", [userId]);
        socket.friendIds = friends.map((f) => f.friend_id);
        friends.forEach((f) => {
          if (isOnline(f.friend_id)) emit.toUser(userId, "presence", { userId: f.friend_id, online: true });
        });
        const convs = await all("SELECT conversation_id FROM conversation_members WHERE user_id = ?", [userId]);
        socket.convIds = convs.map((c) => c.conversation_id);
        convs.forEach((c) => socket.join("conversation_" + c.conversation_id));
      } catch (e) { console.error(e); }
    })();

    emitPresenceToFriends(userId, true);
    run("UPDATE users SET is_online = 1, last_seen = strftime('%s','now') WHERE id = ?", [userId]);

    /* ---- Join a conversation room (for realtime in a chat) ---- */
    socket.on("join_conversation", (data) => {
      const id = data && data.conversationId;
      if (id) socket.join("conversation_" + id);
    });

    /* ---- Send message ---- */
    socket.on("send_message", async (data) => {
      try {
        const conversationId = parseInt(data.conversationId, 10);
        if (!conversationId) return;
        const member = await get("SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?", [conversationId, userId]);
        if (!member) return;

        const text = data.text ? String(data.text).slice(0, 4000) : null;
        const mediaPath = data.mediaPath || null;
        const mediaType = data.mediaType || null;
        if (!text && !mediaPath) return;

        const status = "sent";
        const message = await Message.createMessage({ conversationId, senderId: userId, text, mediaPath, mediaType, status });
        const ts = Math.floor(Date.now() / 1000);
        const preview = mediaType === "image" ? "📷 Foto" : mediaType === "video" ? "📹 Video" : mediaType === "file" ? "📎 File" : (text || "");
        await Conversation.updateLastMessage(conversationId, preview, ts);

        emit.toConversation(conversationId, "new_message", { message: serialize(message), conversationId, _tempId: data._tempId });

        /* mark delivered for others */
        await Message.markDelivered(conversationId, userId);
        emit.toConversation(conversationId, "messages_delivered", { conversationId, by: userId });

        /* notify unread counts + message notifications to other members */
        const members = await Conversation.getMembers(conversationId);
        for (const m of members) {
          if (m.user_id !== userId) {
            const conv = await Conversation.getConversation(conversationId);
            const title = conv && conv.type === "group" && conv.name ? conv.name : "Pesan baru";
            const body = (mediaType ? preview + " dari " : "") + (text || preview);
            await Notification.create({
              userId: m.user_id,
              type: "message",
              title,
              body: text || preview,
              referenceId: conversationId,
            });
            const count = (await Notification.getUnreadCount(m.user_id)).count;
            emit.toUser(m.user_id, "notification_count", { count });
          }
        }
      } catch (err) {
        console.error("send_message error", err);
        socket.emit("message_error", { conversationId: data && data.conversationId });
      }
    });

    /* ---- Typing ---- */
    socket.on("typing", (data) => {
      const conversationId = data && data.conversationId;
      if (!conversationId) return;
      socket.to("conversation_" + conversationId).emit("typing", {
        conversationId,
        userId,
        isTyping: !!data.isTyping,
      });
    });

    /* ---- Mark read ---- */
    socket.on("mark_read", async (data) => {
      try {
        const conversationId = parseInt(data.conversationId, 10);
        if (!conversationId) return;
        const member = await get("SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?", [conversationId, userId]);
        if (!member) return;
        await Message.markRead(conversationId, userId);
        await Conversation.setLastRead(conversationId, userId, Math.floor(Date.now() / 1000));
        emit.toConversation(conversationId, "read_receipt", { conversationId, by: userId });
        const count = (await Notification.getUnreadCount(userId)).count;
        emit.toUser(userId, "notification_count", { count });
      } catch (err) { console.error(err); }
    });

    /* ---- Presence request ---- */
    socket.on("request_presence", (data) => {
      const targetId = data && parseInt(data.userId, 10);
      if (targetId) emit.toUser(userId, "presence", { userId: targetId, online: isOnline(targetId) });
    });

    socket.on("disconnect", () => {
      setOffline(userId, socket.id);
      if (!isOnline(userId)) {
        run("UPDATE users SET is_online = 0 WHERE id = ?", [userId]);
        emitPresenceToFriends(userId, false);
      }
    });
  });
}

function serialize(m) {
  return {
    id: m.id,
    conversation_id: m.conversation_id,
    sender_id: m.sender_id,
    text: m.text,
    media_path: m.media_path,
    media_type: m.media_type,
    status: m.status,
    is_read: m.is_read,
    edited: m.edited,
    deleted: m.deleted,
    created_at: m.created_at,
  };
}

module.exports = {
  initSocket,
  onlineUsers,
  isOnline,
};
function initSocket(io) {
  emit.init(io);
  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error("Token tidak ditemukan"));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.userId;
      next();
    } catch (err) {
      next(new Error("Token tidak valid"));
    }
  });
  registerHandlers(io);
}
