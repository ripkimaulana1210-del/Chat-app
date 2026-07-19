const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth");
const group = require("../controllers/group.controller");

router.use(authMiddleware);
router.get("/", group.listGroups);
router.post("/", group.createGroup);
router.get("/:id", group.getGroup);
router.put("/:id", group.updateGroup);
router.delete("/:id", group.deleteGroup);
router.post("/:id/members", group.addMembers);
router.delete("/:id/members/:userId", group.removeMember);

module.exports = router;
