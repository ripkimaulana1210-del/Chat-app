const User = require("../models/user.model");
const { publicUser } = require("./auth.controller");
const { ok, fail } = require("../middleware/response");
const { sanitizeString, sanitizeInt } = require("../middleware/validate");

async function updateProfile(req, res) {
  try {
    const fields = {};
    if (req.body.username !== undefined) fields.username = sanitizeString(req.body.username, { required: true, maxLength: 30, field: "Username" });
    if (req.body.status !== undefined) fields.status = sanitizeString(req.body.status, { maxLength: 140, field: "Status" });
    if (req.body.avatar !== undefined) fields.avatar = sanitizeString(req.body.avatar, { maxLength: 255 });
    await User.updateUser(req.userId, fields);
    const user = await User.getUserById(req.userId);
    return ok(res, { user: publicUser(user) });
  } catch (err) {
    return fail(res, err.message || "Gagal mengubah profil");
  }
}

async function getById(req, res) {
  try {
    const id = sanitizeInt(req.params.id, { min: 1 });
    const user = await User.getUserById(id);
    if (!user) return fail(res, "User tidak ditemukan", 404);
    return ok(res, { user: publicUser(user) });
  } catch (err) {
    return fail(res, "Gagal memuat user");
  }
}

async function uploadAvatar(req, res) {
  try {
    if (!req.file) return fail(res, "Tidak ada file", 400);
    const path = "/uploads/" + req.file.filename;
    await User.updateUser(req.userId, { avatar: path });
    const user = await User.getUserById(req.userId);
    return ok(res, { user: publicUser(user), avatar: path }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal upload avatar");
  }
}

module.exports = { updateProfile, getById, uploadAvatar };
