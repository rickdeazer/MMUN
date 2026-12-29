import axios from "axios";
import crypto from "crypto";
import {
  CoinConfig,
  CoinTransaction,
  Messages,
  interests,
  userModel,
} from "../models/models.js";
import {
  COIN_PACKAGES,
  DEFAULT_CURRENCY,
  DEFAULT_TIMEZONE,
  DM_UNLOCK_COST_COINS,
  INITIAL_FREE_INTERESTS,
  INITIAL_FREE_NEW_CONTACTS,
  INTEREST_COST_COINS,
  buildDefaultCoinConfig,
  buildPaystackReference,
  computeWalletSummary,
  getCurrencyCode,
  getLocalDateKey,
  normalizeCoinPackages,
  normalizeContactKey,
  resolvePackageById,
  validateVerifiedPaystackPayload,
  verifyPaystackWebhookSignature,
} from "../utils/coinRules.js";
import { decryptSecret, maskSecret } from "../utils/secretBox.js";
import { getNotifierIo } from "./announcements/catchyNotifier.js";

const PAYSTACK_API_BASE = "https://api.paystack.co";
const PENDING_SWEEP_WINDOW_MS = 24 * 60 * 60 * 1000;
const PENDING_SWEEP_LIMIT = 5;
const CONFIG_CACHE_TTL_MS = 15_000;

let cachedConfig = null;
let cachedConfigAt = 0;

function escapeRegex(value = "") {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getTimezone() {
  return String(process.env.ADMIN_GATE_TIMEZONE || DEFAULT_TIMEZONE).trim() || DEFAULT_TIMEZONE;
}

export function invalidateCoinConfigCache() {
  cachedConfig = null;
  cachedConfigAt = 0;
}

export async function getEffectiveCoinConfig({ forceFresh = false } = {}) {
  const now = Date.now();
  if (!forceFresh && cachedConfig && now - cachedConfigAt < CONFIG_CACHE_TTL_MS) {
    return cachedConfig;
  }

  const defaults = buildDefaultCoinConfig(process.env.PAYSTACK_CURRENCY || DEFAULT_CURRENCY);
  let doc = null;
  try {
    doc = await CoinConfig.findOne({ key: "default" }).lean();
  } catch {
    doc = null;
  }

  const envSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  const dbSecret = doc?.paymentSecretKeyEnc ? decryptSecret(doc.paymentSecretKeyEnc) : "";
  const secretKey = dbSecret || envSecret;
  const secretSource = dbSecret ? "admin" : envSecret ? "env" : "none";

  const envPublic = String(process.env.PAYSTACK_PUBLIC_KEY || "").trim();
  const publicKey = String(doc?.paymentPublicKey || "").trim() || envPublic;

  const currency = getCurrencyCode(
    doc?.currency || process.env.PAYSTACK_CURRENCY || DEFAULT_CURRENCY,
  );
  const callbackUrl = String(
    doc?.callbackUrl || process.env.PAYSTACK_CALLBACK_URL || "",
  ).trim();

  const interestCostCoins = Math.max(
    0,
    Math.min(1000, Math.floor(Number(doc?.interestCostCoins ?? defaults.interestCostCoins) || 0)),
  );
  const dmUnlockCostCoins = Math.max(
    0,
    Math.min(1000, Math.floor(Number(doc?.dmUnlockCostCoins ?? defaults.dmUnlockCostCoins) || 0)),
  );
  const initialFreeInterests = Math.max(
    0,
    Math.min(500, Math.floor(Number(doc?.initialFreeInterests ?? defaults.initialFreeInterests) || 0)),
  );
  const dailyFreeInterests = Math.max(
    0,
    Math.min(100, Math.floor(Number(doc?.dailyFreeInterests ?? defaults.dailyFreeInterests) || 0)),
  );
  const initialFreeNewContacts = Math.max(
    0,
    Math.min(100, Math.floor(Number(doc?.initialFreeNewContacts ?? defaults.initialFreeNewContacts) || 0)),
  );
  const dailyFreeNewContacts = Math.max(
    0,
    Math.min(100, Math.floor(Number(doc?.dailyFreeNewContacts ?? defaults.dailyFreeNewContacts) || 0)),
  );

  const packages = normalizeCoinPackages(
    Array.isArray(doc?.packages) && doc.packages.length > 0 ? doc.packages : COIN_PACKAGES,
    { dmUnlockCostCoins },
  );

  const effective = {
    currency,
    interestCostCoins,
    dmUnlockCostCoins,
    initialFreeInterests,
    dailyFreeInterests,
    initialFreeNewContacts,
    dailyFreeNewContacts,
    packages,
    activePackages: packages.filter((p) => p.active !== false),
    secretKey,
    secretSource,
    secretHint: doc?.paymentSecretKeyHint || (secretKey ? maskSecret(secretKey) : ""),
    publicKey,
    callbackUrl,
    checkoutEnabled: Boolean(secretKey),
    updatedAt: doc?.updatedAt || null,
    updatedBy: doc?.updatedBy || "",
  };

  cachedConfig = effective;
  cachedConfigAt = now;
  return effective;
}

export async function isPaystackConfigured() {
  const cfg = await getEffectiveCoinConfig();
  return cfg.checkoutEnabled;
}

function getUserRoom(username = "") {
  return `user:${String(username || "").trim().toLowerCase()}`;
}

function buildCallbackUrl(req, config = {}) {
  const explicit = String(config?.callbackUrl || process.env.PAYSTACK_CALLBACK_URL || "").trim();
  if (/^https?:\/\//i.test(explicit)) return explicit;

  const prod = String(process.env.PRODUCTION_URL || "").trim().replace(/\/+$/, "");
  if (prod) {
    const withScheme = /^https?:\/\//i.test(prod) ? prod : `https://${prod}`;
    return `${withScheme}/coins`;
  }

  const proto = String(req?.headers?.["x-forwarded-proto"] || req?.protocol || "https")
    .split(",")[0]
    .trim();
  const host = String(req?.headers?.["x-forwarded-host"] || req?.get?.("host") || "").trim();
  if (host) return `${proto}://${host}/coins`;
  return "http://localhost:3000/coins";
}

function emitCoinsUpdated(username, wallet) {
  try {
    const io = getNotifierIo();
    if (io && username) {
      io.to(getUserRoom(username)).emit("coins:updated", wallet);
    }
  } catch {
    // Non-fatal socket emit
  }
}

function normalizeUserCoinProjection() {
  return {
    username: 1,
    email: 1,
    coins: 1,
    freeInterestCredits: 1,
    lastDailyFreeInterestDate: 1,
    freeNewContactCredits: 1,
    unlockedContacts: 1,
  };
}

export async function getUserWalletSummary(username, existingConfig = null) {
  const cleanUser = String(username || "").trim();
  if (!cleanUser) return null;
  const [userDoc, cfg] = await Promise.all([
    userModel.findOne({ username: cleanUser }, normalizeUserCoinProjection()).lean(),
    existingConfig || getEffectiveCoinConfig(),
  ]);
  if (!userDoc) return null;
  const todayKey = getLocalDateKey(new Date(), getTimezone());
  return computeWalletSummary(userDoc, todayKey, cfg.currency, cfg);
}

async function fetchRecentCoinTransactions(username, limit = 20) {
  const cleanUser = String(username || "").trim();
  if (!cleanUser) return [];
  const rows = await CoinTransaction.find(
    { username: cleanUser },
    {
      _id: 0,
      reference: 1,
      kind: 1,
      status: 1,
      provider: 1,
      packageId: 1,
      coinsDelta: 1,
      amountMinor: 1,
      currency: 1,
      targetUser: 1,
      creditedAt: 1,
      createdAt: 1,
    },
  )
    .sort({ createdAt: -1 })
    .limit(Math.max(1, Math.min(50, Number(limit) || 20)))
    .lean();
  return rows;
}

async function creditPaystackTransactionAtomically(reference, paystackData = {}) {
  const cleanRef = String(reference || "").trim();
  if (!cleanRef) return { credited: false, alreadyCredited: false, reason: "missing_reference" };

  const existing = await CoinTransaction.findOne({ reference: cleanRef }).lean();
  if (!existing) {
    return { credited: false, alreadyCredited: false, reason: "transaction_not_found" };
  }
  if (existing.status === "success" && existing.creditedAt) {
    const wallet = await getUserWalletSummary(existing.username);
    return { credited: false, alreadyCredited: true, transaction: existing, wallet };
  }

  const validation = validateVerifiedPaystackPayload(paystackData, existing);
  if (!validation.valid) {
    const markFailed = validation.reason === "failed" || validation.reason === "abandoned";
    await CoinTransaction.updateOne(
      { reference: cleanRef, status: "pending" },
      {
        $set: {
          lastVerifiedAt: new Date(),
          ...(markFailed ? { status: "failed" } : {}),
          "meta.lastVerifyReason": validation.reason,
        },
      },
    ).catch(() => {});
    return { credited: false, alreadyCredited: false, reason: validation.reason, transaction: existing };
  }

  // Atomic state transition guarantees exact-once crediting even under concurrent webhook + callback + sweep
  const transitioned = await CoinTransaction.findOneAndUpdate(
    { reference: cleanRef, status: { $ne: "success" } },
    {
      $set: {
        status: "success",
        creditedAt: new Date(),
        lastVerifiedAt: new Date(),
        "meta.paystackStatus": String(paystackData.status || ""),
        "meta.channel": String(paystackData.channel || ""),
        "meta.paidAt": paystackData.paid_at || null,
        "meta.paystackId": paystackData.id || null,
      },
    },
    { new: true },
  );

  if (!transitioned) {
    const wallet = await getUserWalletSummary(existing.username);
    return { credited: false, alreadyCredited: true, transaction: existing, wallet };
  }

  const coinsToAdd = Math.max(0, Math.floor(Number(transitioned.coinsDelta || 0)));
  if (coinsToAdd > 0) {
    await userModel.updateOne(
      { username: transitioned.username },
      { $inc: { coins: coinsToAdd } },
    );
  }

  const wallet = await getUserWalletSummary(transitioned.username);
  if (wallet) emitCoinsUpdated(transitioned.username, wallet);

  return {
    credited: true,
    alreadyCredited: false,
    transaction: transitioned.toObject ? transitioned.toObject() : transitioned,
    wallet,
  };
}

async function callPaystackVerify(reference, secretOverride = "") {
  const secret = secretOverride || (await getEffectiveCoinConfig()).secretKey;
  if (!secret) {
    throw new Error("Purchases are temporarily paused.");
  }
  const resp = await axios.get(
    `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${secret}`,
      },
      timeout: 12000,
    },
  );
  return resp?.data?.data || null;
}

export async function reconcileRecentPendingPurchases(username) {
  const cleanUser = String(username || "").trim();
  const cfg = await getEffectiveCoinConfig();
  if (!cleanUser || !cfg.checkoutEnabled) return { checked: 0, credited: 0 };

  const cutoff = new Date(Date.now() - PENDING_SWEEP_WINDOW_MS);
  const pending = await CoinTransaction.find({
    username: cleanUser,
    provider: "paystack",
    kind: "purchase",
    status: "pending",
    createdAt: { $gte: cutoff },
  })
    .sort({ createdAt: -1 })
    .limit(PENDING_SWEEP_LIMIT)
    .lean();

  let creditedCount = 0;
  for (const tx of pending) {
    try {
      const data = await callPaystackVerify(tx.reference, cfg.secretKey);
      if (data) {
        const res = await creditPaystackTransactionAtomically(tx.reference, data);
        if (res.credited) creditedCount += 1;
      }
    } catch {
      // Keep pending so the next refresh or webhook still reconciles it
    }
  }
  return { checked: pending.length, credited: creditedCount };
}

export async function verifyAndCreditByReference(reference, expectedUsername = "") {
  const cleanRef = String(reference || "").trim();
  if (!cleanRef) return { ok: false, status: "invalid", message: "Missing reference." };

  const tx = await CoinTransaction.findOne({ reference: cleanRef }).lean();
  if (!tx) {
    return { ok: false, status: "not_found", message: "We couldn't find that purchase." };
  }
  if (expectedUsername && tx.username !== expectedUsername) {
    return { ok: false, status: "forbidden", message: "This purchase belongs to another account." };
  }
  if (tx.status === "success" && tx.creditedAt) {
    const wallet = await getUserWalletSummary(tx.username);
    return {
      ok: true,
      status: "already_credited",
      credited: false,
      coinsAdded: tx.coinsDelta,
      wallet,
      message: `${tx.coinsDelta} coins are already ready in your wallet.`,
    };
  }
  const cfg = await getEffectiveCoinConfig();
  if (!cfg.checkoutEnabled) {
    return {
      ok: false,
      status: "not_configured",
      message: "Coin purchases are briefly paused. Try again soon.",
    };
  }

  const data = await callPaystackVerify(cleanRef, cfg.secretKey);
  const result = await creditPaystackTransactionAtomically(cleanRef, data || {});
  const wallet = result.wallet || (await getUserWalletSummary(tx.username, cfg));
  if (result.credited) {
    return {
      ok: true,
      status: "credited",
      credited: true,
      coinsAdded: tx.coinsDelta,
      wallet,
      message: `+${tx.coinsDelta} coins added! Go make your move.`,
    };
  }
  if (result.alreadyCredited) {
    return {
      ok: true,
      status: "already_credited",
      credited: false,
      coinsAdded: tx.coinsDelta,
      wallet,
      message: `${tx.coinsDelta} coins are already ready in your wallet.`,
    };
  }
  return {
    ok: false,
    status: result.reason || "pending",
    wallet,
    message:
      result.reason === "failed" || result.reason === "abandoned"
        ? "That purchase didn't go through."
        : "Still confirming — pull to refresh in a few seconds.",
  };
}

export async function renderCoinsPage(req, res) {
  const username = String(req.user?.username || "").trim();
  const returnRef = String(req.query?.reference || req.query?.trxref || "").trim();
  let returnBanner = null;
  const cfg = await getEffectiveCoinConfig();

  try {
    if (returnRef && username) {
      const verifyRes = await verifyAndCreditByReference(returnRef, username);
      returnBanner = {
        tone: verifyRes.ok ? "ok" : "warn",
        message: verifyRes.message,
      };
    } else if (username) {
      const sweep = await reconcileRecentPendingPurchases(username);
      if (sweep.credited > 0) {
        returnBanner = {
          tone: "ok",
          message: `Added ${sweep.credited} new top-up${sweep.credited === 1 ? "" : "s"} to your balance!`,
        };
      }
    }
  } catch (err) {
    console.warn("[coins] return verify skipped:", err.message);
  }

  const [wallet, transactions] = await Promise.all([
    getUserWalletSummary(username, cfg).catch(() => null),
    fetchRecentCoinTransactions(username, 20).catch(() => []),
  ]);

  const activePackages = cfg.activePackages.length ? cfg.activePackages : cfg.packages;

  return res.render("coins", {
    user: req.user,
    wallet:
      wallet ||
      computeWalletSummary(
        {
          coins: 0,
          freeInterestCredits: cfg.initialFreeInterests,
          freeNewContactCredits: cfg.initialFreeNewContacts,
        },
        getLocalDateKey(new Date(), getTimezone()),
        cfg.currency,
        cfg,
      ),
    packages: activePackages,
    transactions,
    checkoutEnabled: cfg.checkoutEnabled,
    returnBanner,
    returnReference: returnRef,
  });
}

export async function getWalletApi(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const skipReconcile = req.query?.skipReconcile === "1";
    const cfg = await getEffectiveCoinConfig();
    let reconciled = 0;
    if (!skipReconcile) {
      const sweep = await reconcileRecentPendingPurchases(username);
      reconciled = sweep.credited;
    }
    const [wallet, transactions] = await Promise.all([
      getUserWalletSummary(username, cfg),
      fetchRecentCoinTransactions(username, 25),
    ]);
    if (!wallet) {
      return res.status(404).json({ ok: false, message: "Account not found." });
    }
    return res.json({
      ok: true,
      wallet,
      reconciled,
      packages: cfg.activePackages.length ? cfg.activePackages : cfg.packages,
      transactions,
      checkoutEnabled: cfg.checkoutEnabled,
    });
  } catch (err) {
    console.error("[coins] getWalletApi error:", err);
    return res.status(500).json({ ok: false, message: "Couldn't refresh right now." });
  }
}

export async function getTransactionsApi(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const transactions = await fetchRecentCoinTransactions(username, 40);
    return res.json({ ok: true, transactions });
  } catch (err) {
    console.error("[coins] getTransactionsApi error:", err);
    return res.status(500).json({ ok: false, message: "Couldn't load history right now." });
  }
}

export async function initializePaystackPurchase(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const cfg = await getEffectiveCoinConfig();
    const pkg = resolvePackageById(req.body?.packageId, cfg.activePackages);
    if (!username) {
      return res.status(401).json({ ok: false, message: "Please sign in first." });
    }
    if (!pkg) {
      return res.status(400).json({ ok: false, message: "Pick a coin pack to continue." });
    }

    if (!cfg.secretKey) {
      return res.status(503).json({
        ok: false,
        code: "CHECKOUT_PAUSED",
        message: "Coin purchases are briefly paused. Try again soon.",
      });
    }

    const userDoc = await userModel.findOne({ username }, { username: 1, email: 1 }).lean();
    if (!userDoc) {
      return res.status(404).json({ ok: false, message: "Account not found." });
    }

    const emailRaw = String(userDoc.email || req.user?.email || "").trim();
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)
      ? emailRaw
      : `${username.toLowerCase().replace(/[^a-z0-9]/g, "") || "student"}@mmun.app`;

    const currency = cfg.currency;
    const reference = buildPaystackReference(username);
    const callbackUrl = buildCallbackUrl(req, cfg);

    // Save pending transaction BEFORE redirecting so webhooks always find it
    await CoinTransaction.create({
      reference,
      username,
      kind: "purchase",
      status: "pending",
      provider: "paystack",
      packageId: pkg.id,
      coinsDelta: pkg.coins,
      amountMinor: pkg.amountMinor,
      currency,
      meta: {
        packageName: pkg.name,
        callbackUrl,
      },
    });

    let initData;
    try {
      const resp = await axios.post(
        `${PAYSTACK_API_BASE}/transaction/initialize`,
        {
          email,
          amount: pkg.amountMinor,
          currency,
          reference,
          callback_url: callbackUrl,
          metadata: {
            username,
            packageId: pkg.id,
            coins: pkg.coins,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${cfg.secretKey}`,
            "Content-Type": "application/json",
          },
          timeout: 15000,
        },
      );
      initData = resp?.data?.data;
    } catch (payErr) {
      await CoinTransaction.updateOne(
        { reference, status: "pending" },
        { $set: { status: "failed", "meta.initError": payErr?.response?.data?.message || payErr.message } },
      ).catch(() => {});
      console.error("[coins] checkout init failed:", payErr?.response?.data || payErr.message);
      return res.status(502).json({
        ok: false,
        message: "Couldn't open checkout right now. Try again in a moment.",
      });
    }

    if (!initData?.access_code && !initData?.authorization_url) {
      return res.status(502).json({
        ok: false,
        message: "Couldn't open checkout right now. Try again in a moment.",
      });
    }

    return res.status(201).json({
      ok: true,
      reference,
      accessCode: String(initData.access_code || "").trim(),
      authorizationUrl: String(initData.authorization_url || "").trim(),
      coins: pkg.coins,
      amountMajor: pkg.amountMajor,
      currency,
      packageId: pkg.id,
    });
  } catch (err) {
    console.error("[coins] initializePaystackPurchase error:", err);
    return res.status(500).json({ ok: false, message: "Couldn't start right now. Try again." });
  }
}

export async function verifyPaystackPurchase(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const reference = String(req.body?.reference || req.query?.reference || "").trim();
    const result = await verifyAndCreditByReference(reference, username);
    return res.status(result.ok ? 200 : result.status === "forbidden" ? 403 : 400).json(result);
  } catch (err) {
    console.error("[coins] verifyPaystackPurchase error:", err);
    return res.status(500).json({
      ok: false,
      status: "error",
      message: "Still confirming — refresh in a few seconds.",
    });
  }
}

export async function handlePaystackWebhook(req, res) {
  try {
    const cfg = await getEffectiveCoinConfig();
    const secret = cfg.secretKey;
    const signature = String(req.headers["x-paystack-signature"] || "").trim();
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), "utf8");

    if (!secret || !verifyPaystackWebhookSignature(rawBody, signature, secret)) {
      return res.status(401).json({ ok: false });
    }

    const event = String(req.body?.event || "").trim().toLowerCase();
    const data = req.body?.data || {};
    if (event === "charge.success" && data?.reference) {
      await creditPaystackTransactionAtomically(data.reference, data);
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("[coins] webhook error:", err);
    return res.status(500).json({ ok: false });
  }
}

/* ── Interest & Direct Message Atomic Gating Helpers ─────────── */

export async function chargeInterestQuotaOrCoin(username, targetUsername) {
  const cleanUser = String(username || "").trim();
  const cleanTarget = String(targetUsername || "").trim();
  const todayKey = getLocalDateKey(new Date(), getTimezone());
  const cfg = await getEffectiveCoinConfig();
  const cost = cfg.interestCostCoins;

  const existingUser = await userModel
    .findOne({ username: cleanUser }, normalizeUserCoinProjection())
    .lean();
  if (!existingUser) {
    return { allowed: false, code: "USER_NOT_FOUND", message: "Account not found." };
  }

  // Initialize missing legacy fields in Mongo so atomic predicates match cleanly
  const initSet = {};
  if (existingUser.coins === undefined || existingUser.coins === null) initSet.coins = 0;
  if (existingUser.freeInterestCredits === undefined || existingUser.freeInterestCredits === null) {
    initSet.freeInterestCredits = cfg.initialFreeInterests;
  }
  if (existingUser.freeNewContactCredits === undefined || existingUser.freeNewContactCredits === null) {
    initSet.freeNewContactCredits = cfg.initialFreeNewContacts;
  }
  if (Object.keys(initSet).length > 0) {
    await userModel.updateOne({ username: cleanUser }, { $set: initSet });
  }

  // 1) Welcome free interest credit
  const signupFree = await userModel.findOneAndUpdate(
    { username: cleanUser, freeInterestCredits: { $gt: 0 } },
    { $inc: { freeInterestCredits: -1 } },
    { new: true, projection: normalizeUserCoinProjection() },
  );
  if (signupFree) {
    const wallet = computeWalletSummary(signupFree, todayKey, cfg.currency, cfg);
    emitCoinsUpdated(cleanUser, wallet);
    return {
      allowed: true,
      chargeType: "free_signup",
      coinCost: 0,
      wallet,
      message: `Sent! ${wallet.freeInterestCredits} welcome interest${wallet.freeInterestCredits === 1 ? "" : "s"} left.`,
    };
  }

  // 2) Daily free interest
  if (cfg.dailyFreeInterests > 0) {
    const dailyFree = await userModel.findOneAndUpdate(
      { username: cleanUser, lastDailyFreeInterestDate: { $ne: todayKey } },
      { $set: { lastDailyFreeInterestDate: todayKey } },
      { new: true, projection: normalizeUserCoinProjection() },
    );
    if (dailyFree) {
      const wallet = computeWalletSummary(dailyFree, todayKey, cfg.currency, cfg);
      emitCoinsUpdated(cleanUser, wallet);
      return {
        allowed: true,
        chargeType: "free_daily",
        coinCost: 0,
        wallet,
        prevDailyDate: String(existingUser.lastDailyFreeInterestDate || ""),
        message: "Sent using today's free interest!",
      };
    }
  }

  // 3) Free when admin sets cost to 0
  if (cost <= 0) {
    const wallet = computeWalletSummary(existingUser, todayKey, cfg.currency, cfg);
    return { allowed: true, chargeType: "free_daily", coinCost: 0, wallet, message: "Interest sent!" };
  }

  // 4) Paid interest
  const paidUser = await userModel.findOneAndUpdate(
    { username: cleanUser, coins: { $gte: cost } },
    { $inc: { coins: -cost } },
    { new: true, projection: normalizeUserCoinProjection() },
  );
  if (paidUser) {
    const txRef = `int_${crypto.randomBytes(8).toString("hex")}`;
    await CoinTransaction.create({
      reference: txRef,
      username: cleanUser,
      kind: "spend_interest",
      status: "success",
      provider: "internal",
      coinsDelta: -cost,
      targetUser: cleanTarget,
      creditedAt: new Date(),
    }).catch(() => {});
    const wallet = computeWalletSummary(paidUser, todayKey, cfg.currency, cfg);
    emitCoinsUpdated(cleanUser, wallet);
    return {
      allowed: true,
      chargeType: "coins",
      coinCost: cost,
      txRef,
      wallet,
      message: `Sent! ${wallet.coins} coin${wallet.coins === 1 ? "" : "s"} left.`,
    };
  }

  const wallet = await getUserWalletSummary(cleanUser, cfg);
  return {
    allowed: false,
    code: "INSUFFICIENT_COINS",
    cost,
    action: "send_interest",
    wallet,
    message: `You're out of free interests. Grab ${cost} coin${cost === 1 ? "" : "s"} to send it now.`,
  };
}

export async function refundInterestCharge(username, charge) {
  if (!charge?.allowed) return;
  const cleanUser = String(username || "").trim();
  if (!cleanUser) return;
  try {
    if (charge.chargeType === "free_signup") {
      await userModel.updateOne({ username: cleanUser }, { $inc: { freeInterestCredits: 1 } });
    } else if (charge.chargeType === "free_daily") {
      await userModel.updateOne(
        { username: cleanUser },
        { $set: { lastDailyFreeInterestDate: String(charge.prevDailyDate || "") } },
      );
    } else if (charge.chargeType === "coins" && charge.coinCost > 0) {
      await userModel.updateOne({ username: cleanUser }, { $inc: { coins: charge.coinCost } });
      if (charge.txRef) {
        await CoinTransaction.deleteOne({ reference: charge.txRef }).catch(() => {});
      }
    }
    const wallet = await getUserWalletSummary(cleanUser);
    if (wallet) emitCoinsUpdated(cleanUser, wallet);
  } catch (err) {
    console.warn("[coins] refundInterestCharge failed:", err.message);
  }
}

export async function hasDirectMessageAccess(userA, userB) {
  const a = String(userA || "").trim();
  const b = String(userB || "").trim();
  if (!a || !b || a.toLowerCase() === b.toLowerCase()) return false;

  const rxA = new RegExp(`^${escapeRegex(a)}$`, "i");
  const rxB = new RegExp(`^${escapeRegex(b)}$`, "i");
  const aKey = normalizeContactKey(a);
  const bKey = normalizeContactKey(b);

  const [acceptedInterest, userPair, priorMessage] = await Promise.all([
    interests
      .findOne({
        status: "interested",
        $or: [
          { from: rxA, to: rxB },
          { from: rxB, to: rxA },
        ],
      })
      .select("_id")
      .lean(),
    userModel
      .find({ username: { $in: [a, b] } }, { username: 1, unlockedContacts: 1 })
      .lean(),
    Messages.findOne({
      $or: [
        { from: rxA, to: rxB },
        { from: rxB, to: rxA },
      ],
    })
      .select("_id")
      .lean(),
  ]);

  if (acceptedInterest || priorMessage) return true;
  for (const doc of userPair || []) {
    const list = Array.isArray(doc.unlockedContacts)
      ? doc.unlockedContacts.map(normalizeContactKey)
      : [];
    const meKey = normalizeContactKey(doc.username);
    if (meKey === aKey && list.includes(bKey)) return true;
    if (meKey === bKey && list.includes(aKey)) return true;
  }
  return false;
}

export async function getUnlockedContactsForUser(username) {
  const cleanUser = String(username || "").trim();
  if (!cleanUser) return [];
  const rxMe = new RegExp(`^${escapeRegex(cleanUser)}$`, "i");
  const meKey = normalizeContactKey(cleanUser);

  const [meDoc, reverseDocs, msgParticipants] = await Promise.all([
    userModel.findOne({ username: cleanUser }, { unlockedContacts: 1 }).lean(),
    userModel
      .find({ unlockedContacts: meKey }, { username: 1 })
      .lean(),
    Messages.aggregate([
      { $match: { $or: [{ from: rxMe }, { to: rxMe }] } },
      {
        $project: {
          other: {
            $cond: [
              { $eq: [{ $toLower: "$from" }, meKey] },
              "$to",
              "$from",
            ],
          },
        },
      },
      { $group: { _id: "$other" } },
    ]),
  ]);

  const set = new Set();
  const mine = Array.isArray(meDoc?.unlockedContacts) ? meDoc.unlockedContacts : [];
  mine.forEach((n) => { if (n) set.add(String(n).trim().toLowerCase()); });
  (reverseDocs || []).forEach((d) => { if (d?.username) set.add(String(d.username).trim().toLowerCase()); });
  (msgParticipants || []).forEach((m) => { if (m?._id) set.add(String(m._id).trim().toLowerCase()); });
  set.delete(meKey);

  if (!set.size) return [];
  const matchedUsers = await userModel
    .find(
      { username: { $in: Array.from(set).map((u) => new RegExp(`^${escapeRegex(u)}$`, "i")) } },
      { username: 1 },
    )
    .lean();
  return matchedUsers.map((u) => u.username);
}

export async function checkOrChargeDmAccess(fromUsername, toUsername) {
  const from = String(fromUsername || "").trim();
  const to = String(toUsername || "").trim();
  if (!from || !to || from.toLowerCase() === to.toLowerCase()) {
    return { allowed: false, code: "INVALID", message: "Invalid recipient." };
  }

  const alreadyAllowed = await hasDirectMessageAccess(from, to);
  if (alreadyAllowed) {
    return { allowed: true, alreadyUnlocked: true, chargeType: "existing_contact", coinCost: 0 };
  }

  const todayKey = getLocalDateKey(new Date(), getTimezone());
  const toKey = normalizeContactKey(to);
  const cfg = await getEffectiveCoinConfig();
  const dmCost = cfg.dmUnlockCostCoins;

  const existingUser = await userModel
    .findOne({ username: from }, normalizeUserCoinProjection())
    .lean();
  if (!existingUser) {
    return { allowed: false, code: "USER_NOT_FOUND", message: "Account not found." };
  }

  const initSet = {};
  if (existingUser.coins === undefined || existingUser.coins === null) initSet.coins = 0;
  if (existingUser.freeNewContactCredits === undefined || existingUser.freeNewContactCredits === null) {
    initSet.freeNewContactCredits = cfg.initialFreeNewContacts;
  }
  if (existingUser.freeInterestCredits === undefined || existingUser.freeInterestCredits === null) {
    initSet.freeInterestCredits = cfg.initialFreeInterests;
  }
  if (Object.keys(initSet).length > 0) {
    await userModel.updateOne({ username: from }, { $set: initSet });
  }

  // 1) Free new-contact credit
  const freeContact = await userModel.findOneAndUpdate(
    { username: from, freeNewContactCredits: { $gt: 0 } },
    {
      $inc: { freeNewContactCredits: -1 },
      $addToSet: { unlockedContacts: toKey },
    },
    { new: true, projection: normalizeUserCoinProjection() },
  );
  if (freeContact) {
    const wallet = computeWalletSummary(freeContact, todayKey, cfg.currency, cfg);
    emitCoinsUpdated(from, wallet);
    return {
      allowed: true,
      alreadyUnlocked: false,
      chargeType: "free_new_contact",
      coinCost: 0,
      wallet,
      message: `Chat with ${to} unlocked using your free pass!`,
    };
  }

  // 2) Free if admin sets DM unlock cost to 0
  if (dmCost <= 0) {
    await userModel.updateOne({ username: from }, { $addToSet: { unlockedContacts: toKey } });
    const wallet = await getUserWalletSummary(from, cfg);
    return {
      allowed: true,
      alreadyUnlocked: false,
      chargeType: "free_new_contact",
      coinCost: 0,
      wallet,
      message: `Chat with ${to} unlocked!`,
    };
  }

  // 3) Paid new non-contact unlock
  const paidUnlock = await userModel.findOneAndUpdate(
    { username: from, coins: { $gte: dmCost } },
    {
      $inc: { coins: -dmCost },
      $addToSet: { unlockedContacts: toKey },
    },
    { new: true, projection: normalizeUserCoinProjection() },
  );
  if (paidUnlock) {
    const txRef = `dm_${crypto.randomBytes(8).toString("hex")}`;
    await CoinTransaction.create({
      reference: txRef,
      username: from,
      kind: "spend_dm_unlock",
      status: "success",
      provider: "internal",
      coinsDelta: -dmCost,
      targetUser: to,
      creditedAt: new Date(),
    }).catch(() => {});
    const wallet = computeWalletSummary(paidUnlock, todayKey, cfg.currency, cfg);
    emitCoinsUpdated(from, wallet);
    return {
      allowed: true,
      alreadyUnlocked: false,
      chargeType: "coins",
      coinCost: dmCost,
      txRef,
      wallet,
      message: `Chat with ${to} unlocked!`,
    };
  }

  const wallet = await getUserWalletSummary(from, cfg);
  return {
    allowed: false,
    alreadyUnlocked: false,
    code: "INSUFFICIENT_COINS",
    cost: dmCost,
    action: "dm_unlock",
    wallet,
    message: `Unlock this chat for ${dmCost} coin${dmCost === 1 ? "" : "s"} and say hi first.`,
  };
}

export async function refundDmUnlockCharge(fromUsername, toUsername, charge) {
  if (!charge?.allowed || charge.alreadyUnlocked) return;
  const from = String(fromUsername || "").trim();
  const toKey = normalizeContactKey(toUsername);
  try {
    if (charge.chargeType === "free_new_contact") {
      await userModel.updateOne(
        { username: from },
        { $inc: { freeNewContactCredits: 1 }, $pull: { unlockedContacts: toKey } },
      );
    } else if (charge.chargeType === "coins" && charge.coinCost > 0) {
      await userModel.updateOne(
        { username: from },
        { $inc: { coins: charge.coinCost }, $pull: { unlockedContacts: toKey } },
      );
      if (charge.txRef) {
        await CoinTransaction.deleteOne({ reference: charge.txRef }).catch(() => {});
      }
    }
    const wallet = await getUserWalletSummary(from);
    if (wallet) emitCoinsUpdated(from, wallet);
  } catch (err) {
    console.warn("[coins] refundDmUnlockCharge failed:", err.message);
  }
}

export async function unlockDmApi(req, res) {
  try {
    const from = String(req.user?.username || "").trim();
    const to = String(req.body?.targetUser || req.body?.to || "").trim();
    if (!from || !to) {
      return res.status(400).json({ ok: false, message: "Missing recipient username." });
    }
    if (from.toLowerCase() === to.toLowerCase()) {
      return res.status(400).json({ ok: false, message: "You cannot message yourself." });
    }
    const targetExists = await userModel
      .findOne({ username: new RegExp(`^${escapeRegex(to)}$`, "i") }, { username: 1 })
      .lean();
    if (!targetExists) {
      return res.status(404).json({ ok: false, message: "User not found." });
    }

    const result = await checkOrChargeDmAccess(from, targetExists.username);
    if (!result.allowed) {
      return res.status(result.code === "INSUFFICIENT_COINS" ? 402 : 400).json({
        ok: false,
        ...result,
      });
    }
    return res.json({
      ok: true,
      targetUser: targetExists.username,
      ...result,
    });
  } catch (err) {
    console.error("[coins] unlockDmApi error:", err);
    return res.status(500).json({ ok: false, message: "Could not unlock chat right now." });
  }
}

export async function checkDmAccessStatusApi(req, res) {
  try {
    const from = String(req.user?.username || "").trim();
    const to = String(req.query?.targetUser || req.body?.targetUser || "").trim();
    if (!from || !to) {
      return res.status(400).json({ ok: false, message: "Missing recipient username." });
    }
    const cfg = await getEffectiveCoinConfig();
    const [allowed, wallet] = await Promise.all([
      hasDirectMessageAccess(from, to),
      getUserWalletSummary(from, cfg),
    ]);
    return res.json({
      ok: true,
      allowed,
      costCoins: allowed ? 0 : cfg.dmUnlockCostCoins,
      usesFreeCredit: !allowed && Boolean(wallet?.freeNewContactCredits > 0),
      wallet,
    });
  } catch (err) {
    console.error("[coins] checkDmAccessStatusApi error:", err);
    return res.status(500).json({ ok: false, message: "Could not check messaging access." });
  }
}
