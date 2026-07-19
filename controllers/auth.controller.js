const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/user.model");
const { ok, fail } = require("../middleware/response");
const { sanitizeString, sanitizeFriendId } = require("../middleware/validate");

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    user_id: u.friend_id,
    avatar: u.avatar,
    status: u.status,
    is_online: !!u.is_online,
    last_seen: u.last_seen,
    created_at: u.created_at,
  };
}

async function register(req, res) {
  try {
    const username = sanitizeString(req.body.username, { required: true, maxLength: 30, field: "Nama pengguna" });
    const password = sanitizeString(req.body.password, { required: true, maxLength: 100, field: "Password" });
    if (password.length < 4) return fail(res, "Password minimal 4 karakter");

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.createUser({ username, passwordHash });
    const token = signToken(user.id);
    return ok(res, { token, user: publicUser(user) }, 201);
  } catch (err) {
    return fail(res, err.message || "Gagal registrasi");
  }
}

async function login(req, res) {
  try {
    const user_id = sanitizeFriendId(req.body.user_id);
    const password = sanitizeString(req.body.password, { required: true, field: "Password" });
    const user = await User.getUserByFriendId(user_id);
    if (!user) return fail(res, "User ID tidak ditemukan", 401);
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return fail(res, "Password salah", 401);
    const token = signToken(user.id);
    return ok(res, { token, user: publicUser(user) });
  } catch (err) {
    return fail(res, err.message || "Gagal login");
  }
}

async function me(req, res) {
  try {
    const user = await User.getUserById(req.userId);
    if (!user) return fail(res, "User tidak ditemukan", 404);
    return ok(res, { user: publicUser(user) });
  } catch (err) {
    return fail(res, "Gagal memuat profil", 500);
  }
}

module.exports = { register, login, me, publicUser, signToken };
