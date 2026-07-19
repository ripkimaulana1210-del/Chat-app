const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const message = require("../controllers/message.controller");

router.use(authMiddleware);
router.get("/:id", message.getMessages);
router.post("/:id/read", message.markConversationRead);
router.patch("/:id/:messageId", message.editMessage);
router.delete("/:id/:messageId", message.deleteMessage);

module.exports = router;
