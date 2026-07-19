const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const friend = require("../controllers/friend.controller");

router.use(authMiddleware);
router.get("/", friend.listFriends);
router.get("/favorites", friend.listFavorites);
router.get("/online", friend.listOnline);
router.put("/:id/favorite", friend.toggleFavorite);
router.delete("/:id", friend.removeFriend);

module.exports = router;
