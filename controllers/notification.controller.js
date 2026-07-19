const Notification = require("../models/notification.model");
const { ok, fail } = require("../middleware/response");

async function listNotifications(req, res) {
  try {
    const unreadOnly = req.query.unread === "1";
    const notifications = await Notification.getForUser(req.userId, { unreadOnly });
    const count = (await Notification.getUnreadCount(req.userId)).count;
    return ok(res, { notifications, unreadCount: count });
  } catch (err) {
    return fail(res, "Gagal memuat notifikasi");
  }
}

async function markRead(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    await Notification.markRead(id, req.userId);
    const count = (await Notification.getUnreadCount(req.userId)).count;
    return ok(res, { ok: true, unreadCount: count });
  } catch (err) {
    return fail(res, "Gagal menandai notifikasi");
  }
}

async function markAllRead(req, res) {
  try {
    await Notification.markAllRead(req.userId);
    return ok(res, { ok: true, unreadCount: 0 });
  } catch (err) {
    return fail(res, "Gagal menandai notifikasi");
  }
}

module.exports = { listNotifications, markRead, markAllRead };
