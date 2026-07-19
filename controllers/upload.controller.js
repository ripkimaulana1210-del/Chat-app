const Conversation = require("../models/conversation.model");
const Message = require("../models/message.model");
const Notification = require("../models/notification.model");
const { ok, fail } = require("../middleware/response");
const { sanitizeInt } = require("../middleware/validate");
const { upload } = require("../middleware/upload");

let emit = null;
function setEmitter(e) {
  emit = e;
}

async function uploadMedia(req, res) {
  try {
    if (!req.file) return fail(res, "Tidak ada file", 400);
    const conversationId = sanitizeInt(req.body.conversationId, { min: 1 });
    const members = await Conversation.getMembers(conversationId);
    if (!members.find((m) => m.user_id === req.userId)) {
      return fail(res, "Bukan anggota percakapan", 403);
    }
    const mediaType = req.file.mimetype.startsWith("image/") ? "image" : req.file.mimetype.startsWith("video/") ? "video" : "file";
    const text = req.body.text ? String(req.body.text).slice(0, 4000) : null;
    const message = await Message.createMessage({
      conversationId,
      senderId: req.userId,
      text,
      mediaPath: "/uploads/" + req.file.filename,
      mediaType,
      status: "sent",
    });
    const ts = Math.floor(Date.now() / 1000);
    const preview = mediaType === "image" ? "📷 Foto" : mediaType === "video" ? "📹 Video" : "📎 File";
    await Conversation.updateLastMessage(conversationId, text || preview, ts);
    await Message.markDelivered(conversationId, req.userId);
    if (emit) {
      emit.toConversation(conversationId, "new_message", { message, conversationId });
      const conv = await Conversation.getConversation(conversationId);
      for (const m of members) {
        if (m.user_id !== req.userId) {
          await Notification.create({
            userId: m.user_id,
            type: "message",
            title: conv && conv.type === "group" && conv.name ? conv.name : "Pesan baru",
            body: text || preview,
            referenceId: conversationId,
          });
          emit.toUser(m.user_id, "notification_count", { count: await Notification.getUnreadCount(m.user_id).then((r) => r.count) });
        }
      }
    }
    return ok(res, { message }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal upload");
  }
}

module.exports = { upload, setEmitter, uploadMedia };
