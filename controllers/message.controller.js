const Conversation = require("../models/conversation.model");
const Message = require("../models/message.model");
const { ok, fail } = require("../middleware/response");
const { sanitizeString, sanitizeInt } = require("../middleware/validate");

let emit = null;
function setEmitter(e) {
  emit = e;
}

async function getMessages(req, res) {
  try {
    const conversationId = sanitizeInt(req.params.id, { min: 1 });
    const member = await Conversation.getMembers(conversationId);
    if (!member.find((m) => m.user_id === req.userId)) {
      return fail(res, "Bukan anggota percakapan", 403);
    }
    const limit = req.query.limit ? sanitizeInt(req.query.limit, { min: 1, max: 100 }) : 30;
    const before = req.query.before ? sanitizeInt(req.query.before, { min: 1 }) : null;
    const messages = await Message.getConversationMessages(conversationId, { limit, before });
    await Message.markRead(conversationId, req.userId);
    await Conversation.setLastRead(conversationId, req.userId, Math.floor(Date.now() / 1000));
    return ok(res, { messages, hasMore: messages.length === limit });
  } catch (err) {
    return fail(res, err.message || "Gagal memuat pesan");
  }
}

async function editMessage(req, res) {
  try {
    const conversationId = sanitizeInt(req.params.id, { min: 1 });
    const messageId = sanitizeInt(req.params.messageId, { min: 1 });
    const text = sanitizeString(req.body.text, { required: true, maxLength: 4000, field: "Pesan" });
    const msg = await Message.getMessage(messageId);
    if (!msg) return fail(res, "Pesan tidak ditemukan", 404);
    if (msg.conversation_id !== conversationId) return fail(res, "Pesan tidak valid", 403);
    if (msg.sender_id !== req.userId) return fail(res, "Bukan pesan Anda", 403);
    await Message.editMessage(messageId, text);
    const updated = await Message.getMessage(messageId);
    if (emit) emit.toConversation(conversationId, "message_edited", { conversationId, messageId, text });
    return ok(res, { message: updated });
  } catch (err) {
    return fail(res, err.message || "Gagal edit pesan");
  }
}

async function deleteMessage(req, res) {
  try {
    const conversationId = sanitizeInt(req.params.id, { min: 1 });
    const messageId = sanitizeInt(req.params.messageId, { min: 1 });
    const msg = await Message.getMessage(messageId);
    if (!msg) return fail(res, "Pesan tidak ditemukan", 404);
    if (msg.conversation_id !== conversationId) return fail(res, "Pesan tidak valid", 403);
    if (msg.sender_id !== req.userId) return fail(res, "Bukan pesan Anda", 403);
    await Message.deleteMessage(messageId);
    if (emit) emit.toConversation(conversationId, "message_deleted", { conversationId, messageId });
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, err.message || "Gagal hapus pesan");
  }
}

async function markConversationRead(req, res) {
  try {
    const conversationId = sanitizeInt(req.params.id, { min: 1 });
    const member = await Conversation.getMembers(conversationId);
    if (!member.find((m) => m.user_id === req.userId)) return fail(res, "Bukan anggota", 403);
    await Message.markRead(conversationId, req.userId);
    await Conversation.setLastRead(conversationId, req.userId, Math.floor(Date.now() / 1000));
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, err.message || "Gagal menandai dibaca");
  }
}

module.exports = { setEmitter, getMessages, editMessage, deleteMessage, markConversationRead };
