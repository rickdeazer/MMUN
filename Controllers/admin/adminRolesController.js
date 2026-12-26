import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { AdminAuditLog, UserRoleConfig, userModel } from "../../models/models.js";
import { getClientIp } from "../../middlewares/rateLimiter.js";
import {
  FEATURE_PERMISSION_DEFS,
  ensureDefaultRolesSeeded,
  getAllRoles,
  isValidRoleName,
  normalizeRoleKey,
  refreshRoleCache,
  sanitizeRolePayload,
} from "../roles/rolePermissionsHelper.js";

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function logRoleAudit({ event, actor, ip, status = "ok", documentId = "", detail = "" }) {
  try {
    AdminAuditLog.create({
      event,
      actor: String(actor || "admin"),
      ip: String(ip || ""),
      status,
      collectionName: "UserRoleConfig",
      documentId: String(documentId || ""),
      detail: String(detail || "").slice(0, 400),
    }).catch(() => {});
  } catch {}
}

export async function getAdminRoles(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    await ensureDefaultRolesSeeded();
    const [roles, roleCountsAgg] = await Promise.all([
      getAllRoles({ includeInactive: true }),
      userModel.aggregate([
        { $group: { _id: "$Role", count: { $sum: 1 } } },
      ]),
    ]);
    const countsByRole = new Map();
    for (const row of roleCountsAgg || []) {
      const k = String(row._id || "Student").trim().toLowerCase();
      countsByRole.set(k, Number(row.count || 0));
    }

    return res.json({
      ok: true,
      permissionDefs: FEATURE_PERMISSION_DEFS,
      roles: roles.map((r) => ({
        ...r,
        userCount: countsByRole.get(r.name.toLowerCase()) || 0,
      })),
    });
  } catch (err) {
    console.error("Admin getAdminRoles error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load user roles." });
  }
}

export async function seedAdminRoles(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    await ensureDefaultRolesSeeded({ force: true });
    const roles = await getAllRoles({ includeInactive: true });
    logRoleAudit({
      event: "user_roles_seed",
      actor: req.admin?.username,
      ip: getClientIp(req),
      detail: `Ensured default roles (${roles.length} total)`,
    });
    return res.json({ ok: true, count: roles.length });
  } catch (err) {
    console.error("Admin seedAdminRoles error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to seed default roles." });
  }
}

export async function createAdminRole(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const { data, errors } = sanitizeRolePayload(req.body || {}, { isUpdate: false });
    if (errors.length) {
      return res.status(400).json({ ok: false, error: errors[0], errors });
    }
    if (data.key === "admin" || data.key === "founder") {
      data.showOnSignup = false;
    }

    const exists = await UserRoleConfig.findOne({
      $or: [
        { key: data.key },
        { name: new RegExp(`^${data.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      ],
    }).lean();
    if (exists) {
      return res.status(409).json({
        ok: false,
        error: `A role named "${exists.name}" already exists.`,
      });
    }

    const created = await UserRoleConfig.create({
      ...data,
      isSystem: false,
      updatedBy: String(req.admin?.username || "admin"),
    });
    await refreshRoleCache();

    logRoleAudit({
      event: "user_role_create",
      actor: req.admin?.username,
      ip: getClientIp(req),
      documentId: String(created._id),
      detail: `Created role "${created.name}" (${created.permissions.length} perms)`,
    });
    return res.status(201).json({ ok: true, role: created });
  } catch (err) {
    console.error("Admin createAdminRole error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to create role." });
  }
}

export async function updateAdminRole(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = String(req.params?.id || "").trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid role ID." });
    }
    const existing = await UserRoleConfig.findById(id);
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Role not found." });
    }
    const { data, errors } = sanitizeRolePayload(req.body || {}, { isUpdate: true });
    if (errors.length) {
      return res.status(400).json({ ok: false, error: errors[0], errors });
    }
    // Never allow privileged system roles to appear on public signup
    if (existing.key === "admin" || existing.key === "founder") {
      data.showOnSignup = false;
      data.active = true;
    }
    // Keep system role names immutable to avoid breaking legacy accounts
    if (existing.isSystem && data.name && data.name !== existing.name) {
      delete data.name;
    }

    Object.assign(existing, data, {
      updatedBy: String(req.admin?.username || "admin"),
    });
    await existing.save();
    await refreshRoleCache();

    logRoleAudit({
      event: "user_role_update",
      actor: req.admin?.username,
      ip: getClientIp(req),
      documentId: String(existing._id),
      detail: `Updated role "${existing.name}" (signup=${existing.showOnSignup}, perms=${existing.permissions.length})`,
    });
    return res.json({ ok: true, role: existing });
  } catch (err) {
    console.error("Admin updateAdminRole error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to update role." });
  }
}

export async function deleteAdminRole(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = String(req.params?.id || "").trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid role ID." });
    }
    const existing = await UserRoleConfig.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Role not found." });
    }
    if (existing.isSystem) {
      return res.status(400).json({
        ok: false,
        error: "System roles cannot be deleted. You can disable signup visibility instead.",
      });
    }
    const assignedCount = await userModel.countDocuments({ Role: existing.name });
    if (assignedCount > 0) {
      return res.status(409).json({
        ok: false,
        error: `${assignedCount} user(s) still have this role. Reassign them before deleting.`,
      });
    }

    await UserRoleConfig.deleteOne({ _id: existing._id });
    await refreshRoleCache();

    logRoleAudit({
      event: "user_role_delete",
      actor: req.admin?.username,
      ip: getClientIp(req),
      documentId: String(existing._id),
      detail: `Deleted custom role "${existing.name}"`,
    });
    return res.json({ ok: true, deleted: true });
  } catch (err) {
    console.error("Admin deleteAdminRole error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to delete role." });
  }
}

/* ── Dedicated Admin-Managed Sandbox / Test Account ── */

export async function getAdminTestAccount(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    await ensureDefaultRolesSeeded();
    const [testUser, roles] = await Promise.all([
      userModel
        .findOne({ isTestAccount: true })
        .select("username email phone Role Institution course year lastLogin lastSeen createdAt updatedAt")
        .lean(),
      getAllRoles({ includeInactive: false }),
    ]);

    return res.json({
      ok: true,
      roles: roles.map((r) => ({
        name: r.name,
        key: normalizeRoleKey(r.key || r.name),
        permissions: r.permissions,
      })),
      testAccount: testUser
        ? {
            id: String(testUser._id),
            username: testUser.username || "",
            email: testUser.email || "",
            phone: testUser.phone || "",
            role: testUser.Role || "Student",
            institution: testUser.Institution || "",
            passwordConfigured: true,
            lastLogin: testUser.lastLogin || null,
            lastSeen: testUser.lastSeen || null,
            updatedAt: testUser.updatedAt || null,
          }
        : null,
    });
  } catch (err) {
    console.error("Admin getAdminTestAccount error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load test account." });
  }
}

export async function upsertAdminTestAccount(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const body = req.body || {};
    const username = String(body.username || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const role = String(body.role || "Student").trim();
    const institution = String(body.institution || "Moi University").trim().slice(0, 120);
    const password = typeof body.password === "string" ? body.password : "";

    const errors = [];
    if (!username || !/^[a-zA-Z0-9_-]{4,12}$/.test(username)) {
      errors.push("Username must be 4–12 characters (letters, numbers, - or _).");
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push("Enter a valid email address.");
    }
    if (!phone || !/^[0-9]{9,10}$/.test(phone)) {
      errors.push("Phone must be 9 or 10 digits (e.g. 0700000000).");
    }
    const roleValid = await isValidRoleName(role);
    if (!roleValid) {
      errors.push("Selected role does not exist.");
    }

    const existingTest = await userModel.findOne({ isTestAccount: true });
    if (!existingTest && !password) {
      errors.push("Set an initial password (6–12 characters) to create the test account.");
    }
    if (password && (password.length < 6 || password.length > 12)) {
      errors.push("Password must be 6–12 characters to match MMUN login validation.");
    }

    if (errors.length) {
      return res.status(400).json({ ok: false, error: errors[0], errors });
    }

    // Never allow colliding with or overwriting a real (non-test) user's username or email
    const conflictFilter = {
      $or: [{ username }, { email }],
    };
    if (existingTest) {
      conflictFilter._id = { $ne: existingTest._id };
    }
    const conflict = await userModel.findOne(conflictFilter).select("username email isTestAccount").lean();
    if (conflict) {
      return res.status(409).json({
        ok: false,
        error:
          conflict.email === email
            ? "That email is already used by another account."
            : "That username is already used by another account.",
      });
    }

    const saltRounds = Number(process.env.saltRounds) || 10;
    let doc;

    if (existingTest) {
      existingTest.username = username;
      existingTest.email = email;
      existingTest.phone = phone;
      existingTest.Role = role;
      existingTest.Institution = institution;
      existingTest.emailVerified = true;
      if (password) {
        existingTest.password = await bcrypt.hash(password, saltRounds);
      }
      await existingTest.save();
      doc = existingTest;
    } else {
      const hashedPassword = await bcrypt.hash(password, saltRounds);
      doc = await userModel.create({
        username,
        email,
        phone,
        password: hashedPassword,
        emailVerified: true,
        profileLink: "/Assets/media/defaultProfile.png",
        course: "Sandbox Testing",
        year: "N/A",
        Institution: institution,
        Role: role,
        gender: "Other",
        isTestAccount: true,
        updatesIndexes: ["0", "0", "0", "1"],
      });
    }

    logRoleAudit({
      event: existingTest ? "test_account_update" : "test_account_create",
      actor: req.admin?.username,
      ip: getClientIp(req),
      documentId: String(doc._id),
      detail: `Test account "${doc.username}" set to role "${doc.Role}" (passwordChanged=${Boolean(password)})`,
    });

    return res.json({
      ok: true,
      passwordChanged: Boolean(password),
      testAccount: {
        id: String(doc._id),
        username: doc.username,
        email: doc.email,
        phone: doc.phone,
        role: doc.Role,
        institution: doc.Institution,
        passwordConfigured: true,
        lastLogin: doc.lastLogin || null,
        lastSeen: doc.lastSeen || null,
        updatedAt: doc.updatedAt || null,
      },
    });
  } catch (err) {
    console.error("Admin upsertAdminTestAccount error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to save test account." });
  }
}
