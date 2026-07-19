const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const conversation = require("../controllers/conversation.controller");

router.use(authMiddleware);
router.get("/", conversation.listConversations);
router.post("/", conversation.createPrivateConversation);
router.post("/group", conversation.createGroupConversation);
router.get("/:id", conversation.getConversation);

module.exports = router;
