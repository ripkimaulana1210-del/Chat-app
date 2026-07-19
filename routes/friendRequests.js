const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const fr = require("../controllers/friendRequest.controller");

router.use(authMiddleware);
router.get("/search/:friend_id", fr.searchByFriendId);
router.post("/send", fr.sendRequest);
router.get("/incoming", fr.listIncoming);
router.get("/outgoing", fr.listOutgoing);
router.post("/:id/respond", fr.respondRequest);
router.delete("/:id/cancel", fr.cancelRequest);

module.exports = router;
