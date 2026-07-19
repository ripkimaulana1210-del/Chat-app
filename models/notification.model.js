const { run, get, all } = require("../database/db");

async function create({ userId, type, title, body, referenceId = null }) {
  const result = await run(
    "INSERT INTO notifications (user_id, type, title, body, reference_id) VALUES (?, ?, ?, ?, ?)",
    [userId, type, title, body, referenceId]
  );
  return get("SELECT * FROM notifications WHERE id = ?", [result.lastID]);
}

function getForUser(userId, { unreadOnly = false, limit = 50 } = {}) {
  let sql = "SELECT * FROM notifications WHERE user_id = ?";
  if (unreadOnly) sql += " AND is_read = 0";
  sql += " ORDER BY created_at DESC LIMIT ?";
  return all(sql, [userId, limit]);
}

function getUnreadCount(userId) {
  return get("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0", [userId]);
}

function markRead(id, userId) {
  return run("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", [id, userId]);
}

function markAllRead(userId) {
  return run("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [userId]);
}

module.exports = { create, getForUser, getUnreadCount, markRead, markAllRead };
