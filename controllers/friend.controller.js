const Friend = require("../models/friend.model");
const { publicUser } = require("./auth.controller");
const { ok, fail } = require("../middleware/response");
const { sanitizeInt } = require("../middleware/validate");

async function listFriends(req, res) {
  try {
    const friends = await Friend.getFriends(req.userId);
    return ok(res, { friends });
  } catch (err) {
    return fail(res, "Gagal memuat teman");
  }
}

async function listFavorites(req, res) {
  try {
    const favorites = await Friend.getFavoriteFriends(req.userId);
    return ok(res, { favorites: favorites.map(publicUser) });
  } catch (err) {
    return fail(res, "Gagal memuat favorit");
  }
}

async function listOnline(req, res) {
  try {
    const online = await Friend.getOnlineFriends(req.userId);
    return ok(res, { online: online.map(publicUser) });
  } catch (err) {
    return fail(res, "Gagal memuat teman online");
  }
}

async function toggleFavorite(req, res) {
  try {
    const friendId = sanitizeInt(req.params.id, { min: 1 });
    const value = req.body.favorite ? 1 : 0;
    await Friend.toggleFavorite(req.userId, friendId, value);
    return ok(res, { favorite: !!value });
  } catch (err) {
    return fail(res, err.message || "Gagal mengubah favorit");
  }
}

async function removeFriend(req, res) {
  try {
    const friendId = sanitizeInt(req.params.id, { min: 1 });
    const isFriend = await Friend.areFriends(req.userId, friendId);
    if (!isFriend) return fail(res, "Bukan teman", 404);
    await Friend.removeFriendship(req.userId, friendId);
    return ok(res, { ok: true });
  } catch (err) {
    return fail(res, "Gagal menghapus teman");
  }
}

module.exports = { listFriends, listFavorites, listOnline, toggleFavorite, removeFriend };
