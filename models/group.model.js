const { run, get, all } = require("../database/db");

async function createGroup({ name, creatorId, description = null, avatar = null }) {
  const result = await run(
    "INSERT INTO groups (name, creator_id, description, avatar) VALUES (?, ?, ?, ?)",
    [name, creatorId, description, avatar]
  );
  const groupId = result.lastID;
  await run("INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'admin')", [groupId, creatorId]);
  return get("SELECT * FROM groups WHERE id = ?", [groupId]);
}

function getGroup(id) {
  return get("SELECT * FROM groups WHERE id = ?", [id]);
}

function isMember(groupId, userId) {
  return get("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [groupId, userId]);
}

function addMember(groupId, userId, role = "member") {
  return run("INSERT OR IGNORE INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)", [groupId, userId, role]);
}

function removeMember(groupId, userId) {
  return run("DELETE FROM group_members WHERE group_id = ? AND user_id = ?", [groupId, userId]);
}

function removeMemberFromConversation(groupId, userId) {
  return new Promise((resolve, reject) => {
    get("SELECT id FROM conversations WHERE group_id = ? AND type = 'group'", [groupId]).then((conv) => {
      if (!conv) return resolve();
      run("DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?", [conv.id, userId]).then(resolve).catch(reject);
    }).catch(reject);
  });
}

function getMembers(groupId) {
  return all(
    `SELECT u.id, u.username, u.avatar, u.is_online, gm.role
     FROM group_members gm JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = ? ORDER BY gm.role DESC, u.username COLLATE NOCASE ASC`,
    [groupId]
  );
}

function getUserGroups(userId) {
  return all(
    `SELECT g.id, g.name, g.avatar, g.description, g.creator_id,
            (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) AS member_count,
            (SELECT c.id FROM conversations c WHERE c.group_id = g.id LIMIT 1) AS conversation_id
     FROM groups g
     JOIN group_members gm ON gm.group_id = g.id
     WHERE gm.user_id = ?
     ORDER BY g.name COLLATE NOCASE ASC`,
    [userId]
  );
}

function updateGroup(id, fields) {
  const allowed = ["name", "avatar", "description"];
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
  return run(`UPDATE groups SET ${sets.join(", ")} WHERE id = ?`, params);
}

function deleteGroup(id) {
  return new Promise((resolve, reject) => {
    get("SELECT c.id FROM conversations c WHERE c.group_id = ? AND c.type = 'group'", [id]).then((conv) => {
      const chain = conv ? run("DELETE FROM conversations WHERE id = ?", [conv.id]) : Promise.resolve();
      chain.then(() => run("DELETE FROM groups WHERE id = ?", [id])).then(resolve).catch(reject);
    }).catch(reject);
  });
}

module.exports = {
  createGroup,
  getGroup,
  isMember,
  addMember,
  removeMember,
  removeMemberFromConversation,
  getMembers,
  getUserGroups,
  updateGroup,
  deleteGroup,
};
