const { run, get, all } = require("../database/db");

async function areFriends(userId, friendId) {
  return get("SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?", [userId, friendId]);
}

async function addFriendship(userId, friendId) {
  await run("INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)", [userId, friendId]);
  await run("INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)", [friendId, userId]);
}

async function removeFriendship(userId, friendId) {
  await run("DELETE FROM friends WHERE user_id = ? AND friend_id = ?", [userId, friendId]);
  await run("DELETE FROM friends WHERE user_id = ? AND friend_id = ?", [friendId, userId]);
  await run("DELETE FROM favorites WHERE user_id = ? AND friend_id = ?", [userId, friendId]);
  await run("DELETE FROM favorites WHERE user_id = ? AND friend_id = ?", [friendId, userId]);
}

async function getFriends(userId) {
  return all(
    `SELECT u.id, u.username, u.friend_id AS user_id, u.avatar, u.status, u.is_online,
            u.last_seen,
            (SELECT COUNT(*) FROM messages m
              JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
              WHERE cm.user_id = ? AND m.sender_id = u.id AND m.is_read = 0
                AND m.deleted = 0) AS unread,
            (SELECT COUNT(*) FROM favorites fv WHERE fv.user_id = ? AND fv.friend_id = u.id) AS is_favorite
      FROM friends f
      JOIN users u ON u.id = f.friend_id
      WHERE f.user_id = ?
      ORDER BY u.username COLLATE NOCASE ASC`,
    [userId, userId, userId]
  );
}

function getFavoriteFriends(userId) {
  return all(
    `SELECT u.id, u.username, u.avatar, u.is_online
      FROM favorites fv JOIN users u ON u.id = fv.friend_id
      WHERE fv.user_id = ?
      ORDER BY u.username COLLATE NOCASE ASC`,
    [userId]
  );
}

function getOnlineFriends(userId) {
  return all(
    `SELECT u.id, u.username, u.avatar
      FROM friends f JOIN users u ON u.id = f.friend_id
      WHERE f.user_id = ? AND u.is_online = 1
      ORDER BY u.username COLLATE NOCASE ASC`,
    [userId]
  );
}

async function toggleFavorite(userId, friendId, value) {
  if (value) {
    return run("INSERT OR IGNORE INTO favorites (user_id, friend_id) VALUES (?, ?)", [userId, friendId]);
  }
  return run("DELETE FROM favorites WHERE user_id = ? AND friend_id = ?", [userId, friendId]);
}

async function isFavorite(userId, friendId) {
  return get("SELECT 1 FROM favorites WHERE user_id = ? AND friend_id = ?", [userId, friendId]);
}

module.exports = {
  areFriends,
  addFriendship,
  removeFriendship,
  getFriends,
  getFavoriteFriends,
  getOnlineFriends,
  toggleFavorite,
  isFavorite,
};
