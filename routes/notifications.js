const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const notification = require("../controllers/notification.controller");

router.use(authMiddleware);
router.get("/", notification.listNotifications);
router.post("/read-all", notification.markAllRead);
router.post("/:id/read", notification.markRead);

module.exports = router;
