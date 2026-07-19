const User = require("../models/user.model");
const Conversation = require("../models/conversation.model");
const Friend = require("../models/friend.model");
const Group = require("../models/group.model");
const { publicUser } = require("./auth.controller");
const { ok, fail } = require("../middleware/response");
const { sanitizeString } = require("../middleware/validate");

async function search(req, res) {
  try {
    const q = sanitizeString(req.query.q, { maxLength: 50, field: "Query" }) || "";
    if (!q) return ok(res, { friends: [], conversations: [], groups: [] });

    const friends = await Friend.getFriends(req.userId);
    const matchedFriends = friends
      .filter((f) => f.username.toLowerCase().includes(q.toLowerCase()) || (f.user_id || "").includes(q))
      .map(publicUser);

    const conversations = await Conversation.getConversationsForUser(req.userId);
    const matchedConv = conversations
      .filter((c) => c.name && c.name.toLowerCase().includes(q.toLowerCase()))
      .map((c) => ({ id: c.id, type: c.type, name: c.name, avatar: c.avatar, last_message: c.last_message }));

    const groups = await Group.getUserGroups(req.userId);
    const matchedGroups = groups
      .filter((g) => g.name.toLowerCase().includes(q.toLowerCase()))
      .map((g) => ({ id: g.id, name: g.name, avatar: g.avatar, conversationId: g.conversation_id }));

    return ok(res, { friends: matchedFriends, conversations: matchedConv, groups: matchedGroups });
  } catch (err) {
    return fail(res, "Gagal mencari");
  }
}

module.exports = { search };
