const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const uploadController = require("../controllers/upload.controller");

router.use(authMiddleware);
router.post("/media", uploadController.upload.single("media"), uploadController.uploadMedia);

module.exports = router;
