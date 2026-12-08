import mongoose from "mongoose";
import fs from "fs";
import { Group, userModel } from "../../models/models.js";
import { imagekit } from "../../multer.js";

export async function getMyGroups(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json([]);
    }
    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1 })
      .lean();
    if (!user) return res.json([]);
    const userId = user._id;

    const groups = await Group.find({ members: userId })
      .populate("admin", "username")
      .sort({ createdAt: -1 })
      .lean();

    const formatted = groups.map((g) => {
      const adminId = g.admin?._id
        ? g.admin._id.toString()
        : g.admin?.toString?.() || "";
      return {
        _id: g._id.toString(),
        name: g.name,
        icon: g.icon,
        description: g.description || "",
        admin: g.admin?.username || "Unknown",
        membersCount: Array.isArray(g.members) ? g.members.length : 0,
        isAdmin: adminId === userId.toString(),
      };
    });

    return res.json(formatted);
  } catch (err) {
    console.error("[MY GROUPS ERROR]", err.message);
    return res.status(500).json({ error: "Failed to fetch your groups" });
  }
}

export async function addGroupMember(req, res) {
  const username =
    typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const { groupId } = req.params;

  if (!username) {
    return res.status(400).json({ error: "Username is required" });
  }
  if (!mongoose.isValidObjectId(groupId)) {
    return res.status(400).json({ error: "Invalid group ID" });
  }

  try {
    const [actor, userToAdd, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1 }).lean(),
      userModel.findOne({ username }, { _id: 1 }),
      Group.findById(groupId),
    ]);

    if (!actor) return res.status(401).json({ error: "Authenticated user not found" });
    if (!userToAdd) return res.status(404).json({ error: "User not found" });
    if (!group) return res.status(404).json({ error: "Group not found" });

    const actorIdStr = actor._id.toString();
    const isSelfJoin = actorIdStr === userToAdd._id.toString();
    const isMemberOrAdmin =
      group.admin?.toString() === actorIdStr ||
      group.members.some((id) => id.toString() === actorIdStr);

    if (!isSelfJoin && !isMemberOrAdmin) {
      return res
        .status(403)
        .json({ error: "Only group members can add other users" });
    }

    const userIdStr = userToAdd._id.toString();
    if (group.members.some((id) => id.toString() === userIdStr)) {
      return res.status(400).json({ error: "User is already a member" });
    }

    group.members.push(userToAdd._id);
    await group.save();

    await userModel.findByIdAndUpdate(userToAdd._id, {
      $addToSet: { groups: group._id },
    });

    return res.json({ message: `${username} added successfully!` });
  } catch (err) {
    console.error("[JOIN GROUP ERROR]", err);
    return res.status(500).json({ error: "Server error" });
  }
}

export async function renderGroupChatsPage(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).send("Database offline");
    }
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(400).send("Invalid group ID");
    }

    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1 })
      .lean();
    if (!user) return res.status(404).send("User not found");
    const userId = user._id;

    const group = await Group.findById(req.params.groupId)
      .populate("members", "username")
      .populate("admin", "username");

    if (!group) return res.status(404).send("Group not found");

    const members = await userModel.find({ _id: { $in: group.members } }).lean();

    return res.render("groupChats", {
      groupName: group.name,
      groupIcon: group.icon,
      groupDescription: group.description || "No description",
      members,
      admin: group.admin,
      currentUserId: userId.toString(),
      groupId: group._id.toString(),
      currentUsername: req.user.username,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).send("Server error");
  }
}

export async function createGroup(req, res) {
  try {
    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1 })
      .lean();
    if (!user) {
      if (req.file?.path) {
        await fs.promises.unlink(req.file.path).catch(() => {});
      }
      return res.status(404).json({ error: "User not found" });
    }
    const userId = user._id;

    const name = req.body?.name?.trim();
    const description = req.body?.description?.trim() || "";
    const iconUrl = req.body?.iconUrl?.trim();

    if (!name) {
      if (req.file?.path) {
        await fs.promises.unlink(req.file.path).catch(() => {});
      }
      return res.status(400).json({ error: "Group name is required" });
    }

    let finalIcon = iconUrl || null;

    if (req.file) {
      let fileStream = null;
      try {
        fileStream = fs.createReadStream(req.file.path);
        const ext = req.file.mimetype?.split("/")[1] || "png";
        const uploadResult = await imagekit.upload({
          file: fileStream,
          fileName: `${name.replace(/\s+/g, "-")}-${Date.now()}.${ext}`,
          folder: "/groups",
        });

        finalIcon = uploadResult.url;
      } catch (err) {
        console.error("ImageKit upload error:", err);
      } finally {
        fileStream?.destroy();
        if (req.file?.path) {
          await fs.promises.unlink(req.file.path).catch(() => {});
        }
      }
    }

    const group = await Group.create({
      name,
      description,
      icon: finalIcon,
      admin: userId,
      members: [userId],
    });

    await userModel
      .findByIdAndUpdate(userId, {
        $addToSet: { groups: group._id },
      })
      .catch(() => {});

    return res.status(201).json(group);
  } catch (err) {
    console.error("Group creation error:", err);
    return res.status(500).json({ error: "Server error while creating group" });
  }
}

export async function updateGroupDescription(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(400).json({ error: "Invalid group ID" });
    }

    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1 })
      .lean();
    if (!user) return res.status(404).json({ error: "User not found" });

    const { description } = req.body;
    if (typeof description !== "string" || !description.trim()) {
      return res.status(400).json({ error: "Description required" });
    }

    const group = await Group.findById(req.params.groupId).populate("admin");
    if (!group) return res.status(404).json({ error: "Group not found" });

    if (group.admin?._id?.toString() !== user._id.toString()) {
      return res.status(403).json({ error: "Only admin can edit description" });
    }

    group.description = description.trim();
    await group.save();

    return res.json({ success: true, description: group.description });
  } catch (err) {
    console.error("DESC UPDATE ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}

export async function leaveGroup(req, res) {
  try {
    const groupId = req.params.id;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ error: "Invalid group ID" });
    }

    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1 })
      .lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    const userId = user._id;

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    const userIdStr = userId.toString();

    if (
      group.members.length === 1 &&
      group.members[0].toString() === userIdStr
    ) {
      return res.status(400).json({
        error: "You are the only member. Delete the group instead.",
      });
    }

    if (!group.members.some((id) => id.toString() === userIdStr)) {
      return res
        .status(400)
        .json({ error: "You're not a member of this group" });
    }

    group.members = group.members.filter((id) => id.toString() !== userIdStr);

    if (group.admin?.toString() === userIdStr) {
      if (group.members.length > 0) {
        group.admin = group.members[0];
      } else {
        await Group.findByIdAndDelete(groupId);
        return res.json({
          success: true,
          message: "Group deleted as last member left",
        });
      }
    }

    await group.save();

    await userModel.findByIdAndUpdate(userId, {
      $pull: { groups: groupId },
    });
    return res.json({
      success: true,
      message: "You have left the group",
    });
  } catch (error) {
    console.error("[LEAVE GROUP ERROR]", error);
    return res.status(500).json({ error: "Server error" });
  }
}

export async function joinGroupViaLink(req, res) {
  const { groupId } = req.params;

  try {
    if (!req.user) {
      req.session = req.session || {};
      req.session.pendingGroupJoin = groupId;
      return res.redirect("/login");
    }

    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).send("Invalid group ID");
    }

    const user = await userModel.findOne({ username: req.user.username });
    if (!user) return res.status(404).send("User not found");

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).send("Group not found");

    const userIdStr = user._id.toString();
    if (!group.members.some((id) => id.toString() === userIdStr)) {
      group.members.push(user._id);
      await group.save();

      await userModel.findByIdAndUpdate(user._id, {
        $addToSet: { groups: group._id },
      });
    }

    return res.redirect(`/groupChats/${groupId}`);
  } catch (err) {
    console.error("[JOIN LINK ERROR]", err);
    return res.status(500).send("Failed to join group");
  }
}
