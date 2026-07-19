const Group = require("../models/group.model");
const Conversation = require("../models/conversation.model");
const { publicUser } = require("./auth.controller");
const { ok, fail } = require("../middleware/response");
const { sanitizeString, sanitizeArray, sanitizeInt } = require("../middleware/validate");

let emit = null;
function setEmitter(e) {
  emit = e;
}

async function listGroups(req, res) {
  try {
    const groups = await Group.getUserGroups(req.userId);
    return ok(res, { groups });
  } catch (err) {
    return fail(res, "Gagal memuat grup");
  }
}

async function getGroup(req, res) {
  try {
    const groupId = sanitizeInt(req.params.id, { min: 1 });
    if (!(await Group.isMember(groupId, req.userId))) return fail(res, "Bukan anggota grup", 403);
    const group = await Group.getGroup(groupId);
    const conversation = await getConversationForGroup(groupId);
    const members = await Group.getMembers(groupId);
    return ok(res, {
      group: { ...group, conversation_id: conversation ? conversation.id : null },
      members: members.map((m) => ({ ...publicUser(m), role: m.role })),
    });
  } catch (err) {
    return fail(res, "Gagal memuat grup");
  }
}

async function getConversationForGroup(groupId) {
  return Conversation.getConversationByGroup(groupId);
}

async function createGroup(req, res) {
  try {
    const name = sanitizeString(req.body.name, { required: true, maxLength: 40, field: "Nama grup" });
    const description = req.body.description ? sanitizeString(req.body.description, { maxLength: 200 }) : null;
    const memberIds = sanitizeArray(req.body.memberIds, { of: "int" });
    const group = await Group.createGroup({ name, creatorId: req.userId, description, avatar: req.body.avatar || null });
    const conversation = await Conversation.createConversation({
      type: "group",
      name,
      avatar: group.avatar,
      description,
      createdBy: req.userId,
      groupId: group.id,
    });
    await Conversation.addMember(conversation.id, req.userId, "admin");
    const added = [];
    for (const mid of memberIds) {
      if (mid && mid !== req.userId) {
        await Group.addMember(group.id, mid);
        await Conversation.addMember(conversation.id, mid);
        added.push(mid);
        if (emit) emit.toUser(mid, "group_invite", { groupId: group.id, conversationId: conversation.id, name });
      }
    }
    return ok(res, {
      group: { id: group.id, name, avatar: group.avatar, description, conversationId: conversation.id },
      members: added,
    }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal membuat grup");
  }
}

async function addMembers(req, res) {
  try {
    const groupId = sanitizeInt(req.params.id, { min: 1 });
    if (!(await Group.isMember(groupId, req.userId))) return fail(res, "Bukan anggota grup", 403);
    const memberIds = sanitizeArray(req.body.memberIds, { of: "int" });
    const conversation = await getConversationForGroup(groupId);
    for (const mid of memberIds) {
      if (mid && mid !== req.userId && !(await Group.isMember(groupId, mid))) {
        await Group.addMember(groupId, mid);
        if (conversation) await Conversation.addMember(conversation.id, mid);
        if (emit) emit.toUser(mid, "group_invite", { groupId, conversationId: conversation ? conversation.id : null, name: "" });
      }
    }
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, err.message || "Gagal menambah anggota");
  }
}

async function removeMember(req, res) {
  try {
    const groupId = sanitizeInt(req.params.id, { min: 1 });
    const userId = sanitizeInt(req.params.userId, { min: 1 });
    if (!(await Group.isMember(groupId, req.userId))) return fail(res, "Bukan anggota grup", 403);
    if (!(await Group.isMember(groupId, userId))) return fail(res, "Anggota tidak ditemukan", 404);
    const members = await Group.getMembers(groupId);
    const isAdmin = members.find((m) => m.user_id === req.userId)?.role === "admin";
    const targetIsAdmin = members.find((m) => m.user_id === userId)?.role === "admin";
    if (req.userId !== userId && !isAdmin) return fail(res, "Hanya admin yang dapat mengeluarkan", 403);
    if (targetIsAdmin && req.userId !== userId) return fail(res, "Tidak dapat mengeluarkan admin", 403);
    await Group.removeMember(groupId, userId);
    await Group.removeMemberFromConversation(groupId, userId);
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, err.message || "Gagal mengeluarkan anggota");
  }
}

async function updateGroup(req, res) {
  try {
    const groupId = sanitizeInt(req.params.id, { min: 1 });
    if (!(await Group.isMember(groupId, req.userId))) return fail(res, "Bukan anggota grup", 403);
    const fields = {};
    if (req.body.name) fields.name = sanitizeString(req.body.name, { maxLength: 40, field: "Nama grup" });
    if (req.body.description !== undefined) fields.description = sanitizeString(req.body.description, { maxLength: 200 });
    if (req.body.avatar !== undefined) fields.avatar = sanitizeString(req.body.avatar, { maxLength: 255 });
    await Group.updateGroup(groupId, fields);
    const group = await Group.getGroup(groupId);
    return ok(res, { group });
  } catch (err) {
    return fail(res, err.message || "Gagal mengubah grup");
  }
}

async function deleteGroup(req, res) {
  try {
    const groupId = sanitizeInt(req.params.id, { min: 1 });
    const members = await Group.getMembers(groupId);
    const isAdmin = members.find((m) => m.user_id === req.userId)?.role === "admin";
    if (!isAdmin) return fail(res, "Hanya admin yang dapat menghapus grup", 403);
    await Group.deleteGroup(groupId);
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, "Gagal menghapus grup");
  }
}

module.exports = { setEmitter, listGroups, getGroup, createGroup, addMembers, removeMember, updateGroup, deleteGroup };
