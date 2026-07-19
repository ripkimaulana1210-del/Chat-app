const Conversation = require("../models/conversation.model");
const Friend = require("../models/friend.model");
const Group = require("../models/group.model");
const Message = require("../models/message.model");
const User = require("../models/user.model");
const { publicUser } = require("./auth.controller");
const { ok, fail } = require("../middleware/response");
const { sanitizeString, sanitizeArray, sanitizeInt } = require("../middleware/validate");

function conversationToClient(conv, currentUserId) {
  return {
    id: conv.id,
    type: conv.type,
    name: conv.name,
    avatar: conv.avatar,
    description: conv.description,
    created_by: conv.created_by,
    last_message: conv.last_message,
    last_message_at: conv.last_message_at,
    unread: conv.unread || 0,
    group_id: conv.group_id || null,
  };
}

async function listConversations(req, res) {
  try {
    const conversations = await Conversation.getConversationsForUser(req.userId);
    const result = [];
    for (const conv of conversations) {
      let peers = [];
      let title = conv.name;
      let avatar = conv.avatar;
      const members = await Conversation.getMembers(conv.id);
      if (conv.type === "private") {
        const peer = members.find((m) => m.user_id !== req.userId);
        if (peer) {
          const u = await User.getUserById(peer.user_id);
          if (u) {
            peers = [publicUser(u)];
            title = u.username;
            avatar = u.avatar;
          }
        }
      } else {
        const groupId = conv.group_id;
        if (groupId) {
          peers = (await Group.getMembers(groupId)).map((m) => ({
            id: m.id,
            username: m.username,
            avatar: m.avatar,
            role: m.role,
          }));
        }
        title = conv.name;
        avatar = conv.avatar;
      }
      result.push({ ...conversationToClient(conv, req.userId), title, avatar, members: peers });
    }
    return ok(res, { conversations: result });
  } catch (err) {
    return fail(res, "Gagal memuat percakapan");
  }
}

async function getConversation(req, res) {
  try {
    const conversationId = sanitizeInt(req.params.id, { min: 1 });
    const members = await Conversation.getMembers(conversationId);
    if (!members.find((m) => m.user_id === req.userId)) {
      return fail(res, "Bukan anggota percakapan", 403);
    }
    const conv = await Conversation.getConversation(conversationId);
    let peers = [];
    let title = conv.name;
    let avatar = conv.avatar;
    if (conv.type === "private") {
      const peer = members.find((m) => m.user_id !== req.userId);
      if (!peer) return fail(res, "Data percakapan tidak valid", 404);
      const u = await User.getUserById(peer.user_id);
      if (!u) return fail(res, "Data percakapan tidak valid", 404);
      peers = [publicUser(u)];
      title = u.username;
      avatar = u.avatar;
    } else {
      const groupId = conv.group_id;
      if (groupId) {
        peers = (await Group.getMembers(groupId)).map((m) => ({ id: m.id, username: m.username, avatar: m.avatar, role: m.role }));
      }
      title = conv.name;
      avatar = conv.avatar;
    }
    return ok(res, { conversation: { ...conversationToClient(conv, req.userId), title, avatar, members: peers } });
  } catch (err) {
    return fail(res, err.message || "Gagal memuat percakapan");
  }
}

async function createPrivateConversation(req, res) {
  try {
    const targetId = sanitizeInt(req.body.friendId, { min: 1 });
    if (targetId === req.userId) return fail(res, "Tidak bisa chat dengan diri sendiri");
    const target = await User.getUserById(targetId);
    if (!target) return fail(res, "User tidak ditemukan", 404);
    const isFriend = await Friend.areFriends(req.userId, targetId);
    if (!isFriend) return fail(res, "Anda belum berteman dengan user ini", 403);
    let conversation = await Conversation.findPrivateConversation(req.userId, targetId);
    if (!conversation) {
      conversation = await Conversation.createConversation({ type: "private", createdBy: req.userId });
      await Conversation.addMember(conversation.id, req.userId);
      await Conversation.addMember(conversation.id, targetId);
    }
    const u = await User.getUserById(targetId);
    return ok(res, {
      conversation: {
        id: conversation.id,
        type: "private",
        title: u.username,
        avatar: u.avatar,
        last_message: null,
        last_message_at: conversation.last_message_at,
        unread: 0,
        members: [{ id: u.id, username: u.username, avatar: u.avatar }],
      },
    }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal membuat percakapan");
  }
}

async function createGroupConversation(req, res) {
  try {
    const name = sanitizeString(req.body.name, { required: true, maxLength: 40, field: "Nama grup" });
    const memberIds = sanitizeArray(req.body.memberIds, { of: "int" });
    const description = req.body.description ? sanitizeString(req.body.description, { maxLength: 200 }) : null;
    const group = await Group.createGroup({ name, creatorId: req.userId, description, avatar: req.body.avatar || null });
    for (const mid of memberIds) {
      if (mid && mid !== req.userId) {
        const f = await Friend.areFriends(req.userId, mid);
        if (f) await Group.addMember(group.id, mid);
      }
    }
    const conversation = await Conversation.createConversation({
      type: "group",
      name,
      avatar: group.avatar,
      description,
      createdBy: req.userId,
      groupId: group.id,
    });
    await Conversation.addMember(conversation.id, req.userId, "admin");
    for (const mid of memberIds) {
      if (mid && mid !== req.userId) await Conversation.addMember(conversation.id, mid);
    }
    return ok(res, { conversation: { id: conversation.id, type: "group", name, groupId: group.id } }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal membuat grup");
  }
}

module.exports = { listConversations, getConversation, createPrivateConversation, createGroupConversation };
