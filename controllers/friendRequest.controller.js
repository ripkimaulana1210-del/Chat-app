const User = require("../models/user.model");
const Friend = require("../models/friend.model");
const FriendRequest = require("../models/friendRequest.model");
const Conversation = require("../models/conversation.model");
const Notification = require("../models/notification.model");
const { publicUser } = require("./auth.controller");
const { ok, fail } = require("../middleware/response");
const { sanitizeFriendId } = require("../middleware/validate");

let emit = null;
function setEmitter(e) {
  emit = e;
}

async function searchByFriendId(req, res) {
  try {
    const friendId = sanitizeFriendId(req.params.friend_id);

    const me = await User.getUserById(req.userId);
    if (!me) return fail(res, "Akun tidak ditemukan", 404);
    if (friendId === me.friend_id) {
      return fail(res, "Tidak bisa mencari diri sendiri");
    }

    const target = await User.getUserByFriendId(friendId);
    if (!target) return fail(res, "User tidak ditemukan");

    const alreadyFriend = await Friend.areFriends(req.userId, target.id);
    const incoming = await FriendRequest.getPendingBetween(target.id, req.userId);
    const outgoing = await FriendRequest.getPendingBetween(req.userId, target.id);

    return ok(res, {
      user: publicUser(target),
      relation: {
        isFriend: !!alreadyFriend,
        hasIncomingRequest: !!incoming,
        hasOutgoingRequest: !!outgoing,
      },
    });
  } catch (err) {
    return fail(res, err.message || "Gagal mencari user");
  }
}

async function sendRequest(req, res) {
  try {
    const friendId = sanitizeFriendId(req.body.friend_id);

    const target = await User.getUserByFriendId(friendId);
    if (!target) return fail(res, "User tidak ditemukan");
    if (target.id === req.userId) return fail(res, "Tidak bisa menambahkan diri sendiri");

    const alreadyFriend = await Friend.areFriends(req.userId, target.id);
    if (alreadyFriend) return fail(res, "Sudah menjadi teman");

    const existingOut = await FriendRequest.getPendingBetween(req.userId, target.id);
    if (existingOut) return fail(res, "Permintaan pertemanan sudah dikirim");

    const existingIn = await FriendRequest.getPendingBetween(target.id, req.userId);
    if (existingIn) return fail(res, "Permintaan pertemanan sudah diterima dari user ini");

    const request = await FriendRequest.createRequest(req.userId, target.id);
    const sender = await User.getUserById(req.userId);

    await Notification.create({
      userId: target.id,
      type: "friend_request",
      title: "Permintaan pertemanan",
      body: `${sender.username} ingin menambahkan Anda sebagai teman`,
      referenceId: request.id,
    });

    if (emit) emit.toUser(target.id, "friend_request_received", { request: { id: request.id, sender: publicUser(sender) } });
    if (emit) emit.toUser(target.id, "notification_count", { count: await Notification.getUnreadCount(target.id).then((r) => r.count) });

    return ok(res, { request: { id: request.id, status: request.status }, user: publicUser(target) }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal mengirim permintaan");
  }
}

async function listIncoming(req, res) {
  try {
    const requests = await FriendRequest.getIncomingRequests(req.userId);
    return ok(res, { requests });
  } catch (err) {
    return fail(res, "Gagal memuat permintaan");
  }
}

async function listOutgoing(req, res) {
  try {
    const requests = await FriendRequest.getOutgoingRequests(req.userId);
    return ok(res, { requests });
  } catch (err) {
    return fail(res, "Gagal memuat permintaan");
  }
}

async function respondRequest(req, res) {
  try {
    const requestId = parseInt(req.params.id, 10);
    const act = req.body.action;
    if (!["accept", "reject"].includes(act)) return fail(res, "Aksi tidak valid");

    const request = await FriendRequest.getRequestById(requestId);
    if (!request) return fail(res, "Permintaan tidak ditemukan", 404);
    if (request.receiver_id !== req.userId) return fail(res, "Bukan permintaan untuk Anda", 403);
    if (request.status !== "pending") return fail(res, "Permintaan sudah diproses");

    await FriendRequest.setStatus(requestId, act === "accept" ? "accepted" : "rejected");

    if (act === "accept") {
      await Friend.addFriendship(req.userId, request.sender_id);
      let conversation = await Conversation.findPrivateConversation(req.userId, request.sender_id);
      if (!conversation) {
        conversation = await Conversation.createConversation({
          type: "private",
          createdBy: req.userId,
        });
        await Conversation.addMember(conversation.id, req.userId);
        await Conversation.addMember(conversation.id, request.sender_id);
      }
      const sender = await User.getUserById(request.sender_id);
      const receiver = await User.getUserById(req.userId);

      await Notification.create({
        userId: request.sender_id,
        type: "friend_accepted",
        title: "Pertemanan diterima",
        body: `${receiver.username} menerima permintaan pertemanan Anda`,
        referenceId: conversation.id,
      });
      if (emit) emit.toUser(request.sender_id, "friend_request_accepted", {
        friend: publicUser(receiver),
        conversationId: conversation.id,
      });
      if (emit) emit.toUser(request.sender_id, "notification_count", { count: await Notification.getUnreadCount(request.sender_id).then((r) => r.count) });

      return ok(res, { status: "accepted", friend: publicUser(sender), conversationId: conversation.id });
    }

    return ok(res, { status: "rejected" });
  } catch (err) {
    return fail(res, "Gagal memproses permintaan");
  }
}

async function cancelRequest(req, res) {
  try {
    const requestId = parseInt(req.params.id, 10);
    const request = await FriendRequest.getRequestById(requestId);
    if (!request) return fail(res, "Permintaan tidak ditemukan", 404);
    if (request.sender_id !== req.userId) return fail(res, "Bukan permintaan Anda", 403);
    await FriendRequest.setStatus(requestId, "cancelled");
    if (emit) emit.toUser(request.receiver_id, "friend_request_cancelled", { requestId });
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, "Gagal membatalkan");
  }
}

module.exports = {
  setEmitter,
  searchByFriendId,
  sendRequest,
  listIncoming,
  listOutgoing,
  respondRequest,
  cancelRequest,
};
