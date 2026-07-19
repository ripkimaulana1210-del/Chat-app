const { run, get, all } = require("../database/db");

function generateFriendId() {
  return String(Math.floor(10000000 + Math.random() * 90000000));
}

async function createUser({ username, passwordHash }) {
  let friendId;
  let attempt = 0;
  do {
    friendId = generateFriendId();
    attempt++;
    const existing = await get("SELECT id FROM users WHERE friend_id = ?", [friendId]);
    if (!existing) break;
  } while (attempt < 20);
  if (attempt >= 20) throw new Error("Gagal membuat User ID, coba lagi");

  const result = await run(
    "INSERT INTO users (username, friend_id, password_hash) VALUES (?, ?, ?)",
    [username, friendId, passwordHash]
  );
  return getUserById(result.lastID);
}

function getUserById(id) {
  return get("SELECT * FROM users WHERE id = ?", [id]);
}

function getUserByFriendId(friendId) {
  return get("SELECT * FROM users WHERE friend_id = ?", [String(friendId)]);
}

function updateUser(id, fields) {
  const allowed = ["username", "avatar", "status", "is_online", "last_seen", "password_hash"];
  const sets = [];
  const params = [];
  for (const k of Object.keys(fields)) {
    if (allowed.includes(k)) {
      sets.push(`${k} = ?`);
      params.push(fields[k]);
    }
  }
  if (!sets.length) return Promise.resolve();
  params.push(id);
  return run(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, params);
}

function setOnline(id, online) {
  return run("UPDATE users SET is_online = ?, last_seen = strftime('%s','now') WHERE id = ?", [
    online ? 1 : 0,
    id,
  ]);
}

function setLastSeen(id) {
  return run("UPDATE users SET last_seen = strftime('%s','now') WHERE id = ?", [id]);
}

function isValidFriendId(value) {
  return typeof value === "string" && /^\d{8}$/.test(value);
}

module.exports = {
  createUser,
  getUserById,
  getUserByFriendId,
  isValidFriendId,
  updateUser,
  setOnline,
  setLastSeen,
};
