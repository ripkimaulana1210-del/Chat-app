const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const user = require("../controllers/user.controller");
const { upload } = require("../middleware/upload");

router.use(authMiddleware);
router.put("/me", user.updateProfile);
router.post("/me/avatar", upload.single("media"), user.uploadAvatar);
router.get("/:id", user.getById);

module.exports = router;
