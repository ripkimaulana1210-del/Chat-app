const { run, get, all } = require("../database/db");

async function findPrivateConversation(userA, userB) {
  return get(
    `SELECT c.id FROM conversations c
     JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
     JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
     WHERE c.type = 'private'`,
    [userA, userB]
  );
}

async function createConversation({ type = "private", name = null, avatar = null, description = null, createdBy = null, groupId = null }) {
  const result = await run(
    "INSERT INTO conversations (type, name, avatar, description, created_by, group_id, last_message_at) VALUES (?, ?, ?, ?, ?, ?, strftime('%s','now'))",
    [type, name, avatar, description, createdBy, groupId]
  );
  return get("SELECT * FROM conversations WHERE id = ?", [result.lastID]);
}

async function addMember(conversationId, userId, role = "member") {
  return run(
    "INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, ?)",
    [conversationId, userId, role]
  );
}

async function getMembers(conversationId) {
  return all("SELECT user_id, role FROM conversation_members WHERE conversation_id = ?", [conversationId]);
}

async function getConversation(id) {
  return get("SELECT * FROM conversations WHERE id = ?", [id]);
}

function getConversationByGroup(groupId) {
  return get("SELECT * FROM conversations WHERE group_id = ? AND type = 'group'", [groupId]);
}

async function getConversationsForUser(userId) {
  return all(
    `SELECT c.id, c.type, c.name, c.avatar, c.description, c.created_by,
            c.last_message, c.last_message_at,
            (SELECT COUNT(*) FROM messages m
               WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.is_read = 0 AND m.deleted = 0) AS unread
     FROM conversations c
     JOIN conversation_members cm ON cm.conversation_id = c.id
     WHERE cm.user_id = ?
     ORDER BY c.last_message_at DESC`,
    [userId, userId]
  );
}

function updateLastMessage(conversationId, text, ts) {
  return run("UPDATE conversations SET last_message = ?, last_message_at = ? WHERE id = ?", [
    text,
    ts,
    conversationId,
  ]);
}

function setLastRead(conversationId, userId, ts) {
  return run("UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?", [
    ts,
    conversationId,
    userId,
  ]);
}

function getUnreadCount(conversationId, userId) {
  return get(
    "SELECT COUNT(*) AS count FROM messages WHERE conversation_id = ? AND sender_id != ? AND is_read = 0 AND deleted = 0",
    [conversationId, userId]
  );
}

module.exports = {
  findPrivateConversation,
  createConversation,
  addMember,
  getMembers,
  getConversation,
  getConversationByGroup,
  getConversationsForUser,
  updateLastMessage,
  setLastRead,
  getUnreadCount,
};
