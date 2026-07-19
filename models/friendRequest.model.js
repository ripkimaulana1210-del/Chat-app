const { run, get, all } = require("../database/db");

function getRequestById(id) {
  return get("SELECT * FROM friend_requests WHERE id = ?", [id]);
}

function getPendingBetween(senderId, receiverId) {
  return get(
    "SELECT * FROM friend_requests WHERE sender_id = ? AND receiver_id = ? AND status = 'pending'",
    [senderId, receiverId]
  );
}

function getIncomingRequests(userId) {
  return all(
    `SELECT fr.id, fr.sender_id, fr.status, fr.created_at,
            u.username, u.friend_id AS user_id, u.avatar, u.status as bio
     FROM friend_requests fr
     JOIN users u ON u.id = fr.sender_id
     WHERE fr.receiver_id = ? AND fr.status = 'pending'
     ORDER BY fr.created_at DESC`,
    [userId]
  );
}

function getOutgoingRequests(userId) {
  return all(
    `SELECT fr.id, fr.receiver_id, fr.status, fr.created_at,
            u.username, u.friend_id AS user_id, u.avatar
     FROM friend_requests fr
     JOIN users u ON u.id = fr.receiver_id
     WHERE fr.sender_id = ? AND fr.status = 'pending'
     ORDER BY fr.created_at DESC`,
    [userId]
  );
}

async function createRequest(senderId, receiverId) {
  const result = await run(
    "INSERT INTO friend_requests (sender_id, receiver_id, status) VALUES (?, ?, 'pending')",
    [senderId, receiverId]
  );
  return getRequestById(result.lastID);
}

function setStatus(id, status) {
  return run("UPDATE friend_requests SET status = ?, updated_at = strftime('%s','now') WHERE id = ?", [
    status,
    id,
  ]);
}

module.exports = {
  getRequestById,
  getPendingBetween,
  getIncomingRequests,
  getOutgoingRequests,
  createRequest,
  setStatus,
};
