const { run, get, all } = require("../database/db");

async function createMessage({ conversationId, senderId, text, mediaPath, mediaType, status = "sent" }) {
  const result = await run(
    `INSERT INTO messages (conversation_id, sender_id, text, media_path, media_type, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [conversationId, senderId, text || null, mediaPath || null, mediaType || null, status]
  );
  return getMessage(result.lastID);
}

function getMessage(id) {
  return get(
    `SELECT id, conversation_id, sender_id, text, media_path, media_type,
            status, is_read, edited, deleted, created_at
     FROM messages WHERE id = ?`,
    [id]
  );
}

async function getConversationMessages(conversationId, { limit = 30, before } = {}) {
  const params = [conversationId];
  let sql = `SELECT id, conversation_id, sender_id, text, media_path, media_type,
                    status, is_read, edited, deleted, created_at
             FROM messages WHERE conversation_id = ?`;
  if (before) {
    sql += " AND id < ?";
    params.push(before);
  }
  sql += " ORDER BY id DESC LIMIT ?";
  params.push(limit);
  const rows = await all(sql, params);
  return rows.reverse();
}

function markRead(conversationId, readerId) {
  return run(
    "UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_id != ? AND is_read = 0",
    [conversationId, readerId]
  );
}

function markDelivered(conversationId, exceptSenderId) {
  return run(
    "UPDATE messages SET status = 'delivered' WHERE conversation_id = ? AND sender_id != ? AND status = 'sent'",
    [conversationId, exceptSenderId]
  );
}

function setStatus(id, status) {
  return run("UPDATE messages SET status = ? WHERE id = ?", [status, id]);
}

function editMessage(id, text) {
  return run("UPDATE messages SET text = ?, edited = 1 WHERE id = ?", [text, id]);
}

function deleteMessage(id) {
  return run(
    "UPDATE messages SET text = NULL, deleted = 1, media_path = NULL, media_type = NULL WHERE id = ?",
    [id]
  );
}

module.exports = {
  createMessage,
  getMessage,
  getConversationMessages,
  markRead,
  markDelivered,
  setStatus,
  editMessage,
  deleteMessage,
};
