const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const search = require("../controllers/search.controller");

router.use(authMiddleware);
router.get("/", search.search);

module.exports = router;
