import { error, profile } from "console";
import { findUser } from "./saveFunctions.js";
import { validate } from "./saveFunctions.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { userModel } from "./models.js";
import fs from "fs";
import { imagekit } from "../multer.js";
import { consumeSignupVerificationToken } from "../Controllers/emails/emailVerificationController.js";
import {
  buildUserJwtRoleClaims,
  ensureRoleCacheFresh,
  getSignupRoles,
  isAllowedSignupRole,
  serializeRoleJsonSafe,
} from "../Controllers/roles/rolePermissionsHelper.js";
import { getEffectiveCoinConfig } from "../Controllers/coinsController.js";

async function renderSignupWithErrors(res, errorList) {
  const signupRoles = await getSignupRoles().catch(() => []);
  return res.render("index", {
    errors: errorList,
    signupRoles,
    signupRolesJson: serializeRoleJsonSafe(signupRoles),
  });
}

let errors = [];
const validateUser = async (req, res) => {
  let {
    usernameS,
    passwordS,
    passwordCS,
    phoneS,
    emailS,
    emailVerificationToken,
    Role,
    course,
    Year,
    Campus,
    birthYear,
    birthMonth,
    birthDay,
    gender,
  } = req.body;

  let errors = [];
  birthDay = Number(birthDay);
  birthMonth = Number(birthMonth);
  birthYear = Number(birthYear);
  let Institution = typeof Campus === "string" ? Campus.trim() : "";
  let courseName = "";
  let yearPrecise = "";

  const allowedRoleDoc = await isAllowedSignupRole(Role);
  const resolvedRoleName = allowedRoleDoc ? allowedRoleDoc.name : "";
  const profileMode = allowedRoleDoc?.signupProfileMode || "simple";

  if (!allowedRoleDoc) {
    errors.push("Please select a valid account role.");
  }

  if (profileMode === "department") {
    courseName = Array.isArray(course) ? course[0] : course;
    yearPrecise = Array.isArray(Year) ? Year[Year.length - 1] : Year;
  } else if (profileMode === "lecturer") {
    courseName = Array.isArray(course) ? course[1] : course;
    yearPrecise = Array.isArray(Year) ? Year[Year.length - 1] : Year;
  } else if (profileMode === "student") {
    courseName = Array.isArray(course) ? course[0] : course;
    yearPrecise = Array.isArray(Year) ? Year[0] : Year;
  } else {
    // Simple or experience-based roles (Advertiser, Announcer, Employer, Travel Operator, custom)
    const rawCourse = Array.isArray(course) ? course.find((v) => v && String(v).trim()) : course;
    courseName = String(rawCourse || resolvedRoleName || "General").trim();
    const rawYear = Array.isArray(Year) ? Year.find((v) => v && String(v).trim()) : Year;
    yearPrecise = String(rawYear || "N/A").trim();
  }

  const saltRounds = Number(process.env.saltRounds) || 10;
  let username = typeof usernameS === "string" ? usernameS.trim() : "";
  let password = typeof passwordS === "string" ? passwordS : "";
  let passwordConfirm = typeof passwordCS === "string" ? passwordCS : "";
  let phone = typeof phoneS === "string" ? phoneS.trim() : "";
  let email = typeof emailS === "string" ? emailS.trim().toLowerCase() : "";

  if (!username) errors.push("You must provide a username");
  else if (!username.match(/^[a-zA-Z0-9_-]+$/)) errors.push("Username can only contain letters, numbers, - or _");
  else if (username.length < 4) errors.push("Username must be at least 4 characters");
  else if (username.length > 12) errors.push("Username must not exceed 12 characters");

  if (!phone) errors.push("You must enter phone number");
  else if (!phone.match(/^[0-9]+$/)) errors.push("Invalid phone number");
  else if (phone.length !== 9 && phone.length !== 10) errors.push("Phone must have 10 digits");

  if (!email) errors.push("You must provide an email address");
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push("Please enter a valid email address");
  } else if (!consumeSignupVerificationToken(email, emailVerificationToken)) {
    errors.push("Please verify your email with the 6-digit code before completing signup");
  }

  if (!password) errors.push("You must provide a password");
  else if (password.length < 6) errors.push("Password must be at least 6 characters");
  else if (password.length > 12) errors.push("Password cannot exceed 12 characters");

  if (!passwordConfirm) errors.push("You must confirm your password");
  else if (password !== passwordConfirm) errors.push("Passwords do not match");

  const reqFile = req.file;
  if (errors.length) {
    if (reqFile?.path) {
      await fs.promises.unlink(reqFile.path).catch(() => {});
    }
    return renderSignupWithErrors(res, errors);
  }

  let profileLink = "/Assets/media/defaultProfile.png";

  try {
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    const existingUser = await userModel.findOne({
      $or: [{ username }, { email }],
    });
    if (existingUser) {
      if (reqFile?.path) {
        await fs.promises.unlink(reqFile.path).catch(() => {});
      }
      const dupMsg =
        existingUser.email === email
          ? "An account with this email already exists"
          : "Username already taken 😌";
      return renderSignupWithErrors(res, [dupMsg]);
    }
    if (reqFile) {
      let fileStream = null;
      try {
        fileStream = fs.createReadStream(reqFile.path);
        const uploadRes = await imagekit.upload({
          file: fileStream,
          fileName: reqFile.filename,
          folder: "/uploads/profile",
        });

        profileLink = uploadRes.url;
      } catch (uploadErr) {
        return renderSignupWithErrors(res, ["Profile photo upload failed. Please try again."]);
      } finally {
        fileStream?.destroy();
        if (reqFile.path) {
          await fs.promises.unlink(reqFile.path).catch(() => {});
        }
      }
    }
    const coinCfg = await getEffectiveCoinConfig().catch(() => null);
    await userModel.create({
      username,
      password: hashedPassword,
      phone,
      email,
      emailVerified: true,
      profileLink,
      course: courseName,
      year: yearPrecise,
      birthDay,
      birthMonth,
      birthYear,
      updatesIndexes: ['0', '0', '0', '1'],
      Institution,
      Role: resolvedRoleName,
      gender,
      coins: 0,
      freeInterestCredits: Number(coinCfg?.initialFreeInterests ?? 5),
      freeNewContactCredits: Number(coinCfg?.initialFreeNewContacts ?? 1),
      lastDailyFreeInterestDate: "",
      unlockedContacts: [],
    });

    res.render("login", { errors: ["Your Account has been created"] });
  } catch (err) {
    console.error("DB ERROR — code:", err.code, "message:", err.message);
    if (err.code == 11000) {
      errors = err.keyPattern?.email
        ? ["An account with this email already exists"]
        : ["Username already taken 😌"];
    } else {
      errors = ["Something went wrong. Please Try again"];
    }
    return renderSignupWithErrors(res, errors);
  }
};

const validateLogin = async (userData) => {
  errors = [];
  let { usernameL, takeBack, passwordL, fcm_token: fcmToken} = userData;
  let username = usernameL;
  let password = passwordL;
  let fcmData = {};
  if (fcmToken && fcmToken.trim() !== "") {
    fcmData = {
      token: fcmToken,
      isvalid: true};
  } else {
    console.warn("No valid FCM token provided.");
  }
  if (!username) errors.push("Please provide a username");
  else if (username.length < 3) errors.push("Invalid username (<3 char)");
  else if (username.length > 12) errors.push("Invalid username (>12 char)");

  if (!password) errors.push("Please provide a password");

  if (errors.length) {
    return { status: "failed", errors };
  } else {
    const findResults = await findUser(username, password, fcmData?.token);
    if (findResults.status === "success") {
      await ensureRoleCacheFresh();
      const roleClaims = buildUserJwtRoleClaims(
        findResults.Role || "Student",
        findResults.isTestAccount,
      );
      let user = findResults.user;
      user.takeBack = takeBack;
      user.Role = roleClaims.Role;
      user.roleKey = roleClaims.roleKey;
      user.permissions = roleClaims.permissions;
      const token = jwt.sign(
        {
          userId: user.id || user._id,
          username: user.username,
          profileLink: user.profileLink,
          fcmToken: findResults.fcmToken || null,
          Role: roleClaims.Role,
          roleKey: roleClaims.roleKey,
          permissions: roleClaims.permissions,
          isTestAccount: roleClaims.isTestAccount,
        },
        process.env.JWT_SECRET,
        { expiresIn: "300m" },
      );
      return { status: "success", token, user };
    } else {
      return {
        status: "failed",
        errors: ["401 Unauthorized", "invalid username or password"],
      };
    }
  }
};

export { validateUser, validateLogin, errors };
