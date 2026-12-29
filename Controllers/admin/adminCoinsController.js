import { CoinConfig, CoinTransaction } from "../../models/models.js";
import {
  DEFAULT_CURRENCY,
  getCurrencyCode,
  normalizeCoinPackages,
} from "../../utils/coinRules.js";
import {
  canEncryptSecrets,
  encryptSecret,
  maskSecret,
} from "../../utils/secretBox.js";
import {
  getEffectiveCoinConfig,
  invalidateCoinConfigCache,
} from "../coinsController.js";
import { writeAuditLog } from "./adminController.js";

function getWebhookUrlFromReq(req) {
  const prod = String(process.env.PRODUCTION_URL || "").trim().replace(/\/+$/, "");
  if (prod) {
    const withScheme = /^https?:\/\//i.test(prod) ? prod : `https://${prod}`;
    return `${withScheme}/api/coins/paystack/webhook`;
  }
  const proto = String(req?.headers?.["x-forwarded-proto"] || req?.protocol || "https")
    .split(",")[0]
    .trim();
  const host = String(req?.headers?.["x-forwarded-host"] || req?.get?.("host") || "").trim();
  if (host) return `${proto}://${host}/api/coins/paystack/webhook`;
  return "https://<your-domain>/api/coins/paystack/webhook";
}

function clampInt(raw, fallback, min, max) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export async function getAdminCoinsConfig(req, res) {
  try {
    const [cfg, statsAgg, recentTx] = await Promise.all([
      getEffectiveCoinConfig({ forceFresh: true }),
      CoinTransaction.aggregate([
        {
          $group: {
            _id: { kind: "$kind", status: "$status" },
            count: { $sum: 1 },
            coins: { $sum: "$coinsDelta" },
            amountMinor: { $sum: "$amountMinor" },
          },
        },
      ]).catch(() => []),
      CoinTransaction.find(
        {},
        {
          _id: 0,
          reference: 1,
          username: 1,
          kind: 1,
          status: 1,
          packageId: 1,
          coinsDelta: 1,
          amountMinor: 1,
          currency: 1,
          targetUser: 1,
          createdAt: 1,
        },
      )
        .sort({ createdAt: -1 })
        .limit(20)
        .lean()
        .catch(() => []),
    ]);

    let revenueMajor = 0;
    let coinsSold = 0;
    let pendingPurchases = 0;
    let successfulPurchases = 0;

    for (const row of statsAgg || []) {
      const kind = row?._id?.kind;
      const status = row?._id?.status;
      if (kind === "purchase" && status === "success") {
        revenueMajor += (Number(row.amountMinor) || 0) / 100;
        coinsSold += Number(row.coins) || 0;
        successfulPurchases += Number(row.count) || 0;
      } else if (kind === "purchase" && status === "pending") {
        pendingPurchases += Number(row.count) || 0;
      }
    }

    return res.json({
      ok: true,
      config: {
        currency: cfg.currency,
        interestCostCoins: cfg.interestCostCoins,
        dmUnlockCostCoins: cfg.dmUnlockCostCoins,
        initialFreeInterests: cfg.initialFreeInterests,
        dailyFreeInterests: cfg.dailyFreeInterests,
        initialFreeNewContacts: cfg.initialFreeNewContacts,
        dailyFreeNewContacts: cfg.dailyFreeNewContacts,
        packages: cfg.packages,
        hasSecretKey: Boolean(cfg.secretKey),
        secretSource: cfg.secretSource,
        secretHint: cfg.secretHint,
        publicKey: cfg.publicKey,
        callbackUrl: cfg.callbackUrl,
        checkoutEnabled: cfg.checkoutEnabled,
        canSaveSecrets: canEncryptSecrets(),
        webhookUrl: getWebhookUrlFromReq(req),
        updatedAt: cfg.updatedAt,
        updatedBy: cfg.updatedBy,
      },
      stats: {
        activePackages: cfg.activePackages.length,
        revenueMajor: Math.round(revenueMajor * 100) / 100,
        coinsSold,
        successfulPurchases,
        pendingPurchases,
      },
      recentTransactions: recentTx,
    });
  } catch (err) {
    console.error("[adminCoins] getAdminCoinsConfig error:", err);
    return res.status(500).json({ ok: false, error: "Could not load coin settings." });
  }
}

export async function updateAdminCoinsConfig(req, res) {
  try {
    const body = req.body || {};
    const existingDoc = await CoinConfig.findOne({ key: "default" }).lean();
    const current = await getEffectiveCoinConfig({ forceFresh: true });

    const currency = getCurrencyCode(body.currency || current.currency || DEFAULT_CURRENCY);
    const interestCostCoins = clampInt(body.interestCostCoins, current.interestCostCoins, 0, 1000);
    const dmUnlockCostCoins = clampInt(body.dmUnlockCostCoins, current.dmUnlockCostCoins, 0, 1000);
    const initialFreeInterests = clampInt(body.initialFreeInterests, current.initialFreeInterests, 0, 500);
    const dailyFreeInterests = clampInt(body.dailyFreeInterests, current.dailyFreeInterests, 0, 100);
    const initialFreeNewContacts = clampInt(body.initialFreeNewContacts, current.initialFreeNewContacts, 0, 100);
    const dailyFreeNewContacts = clampInt(body.dailyFreeNewContacts, current.dailyFreeNewContacts, 0, 100);

    const packages = normalizeCoinPackages(body.packages || current.packages, {
      dmUnlockCostCoins,
    });
    if (!packages.some((p) => p.active !== false)) {
      return res.status(400).json({
        ok: false,
        error: "Keep at least one active coin pack.",
      });
    }

    const callbackUrlRaw = String(body.callbackUrl ?? current.callbackUrl ?? "").trim();
    if (callbackUrlRaw && !/^https?:\/\/[^\s]+$/i.test(callbackUrlRaw)) {
      return res.status(400).json({
        ok: false,
        error: "Return URL must start with https:// or http://.",
      });
    }

    const paymentPublicKey = String(body.paymentPublicKey ?? current.publicKey ?? "").trim().slice(0, 180);

    const setPayload = {
      key: "default",
      currency,
      interestCostCoins,
      dmUnlockCostCoins,
      initialFreeInterests,
      dailyFreeInterests,
      initialFreeNewContacts,
      dailyFreeNewContacts,
      packages: packages.map((p, i) => ({
        id: p.id,
        name: p.name,
        coins: p.coins,
        amountMajor: p.amountMajor,
        amountMinor: p.amountMinor,
        badge: p.badge,
        tagline: p.tagline,
        active: p.active !== false,
        sortOrder: i,
      })),
      paymentPublicKey,
      callbackUrl: callbackUrlRaw.slice(0, 300),
      updatedBy: String(req.adminSession?.username || "admin"),
    };

    let secretAction = "unchanged";
    const incomingSecret = String(body.paymentSecretKey || "").trim();
    if (body.clearSecretKey === true) {
      setPayload.paymentSecretKeyEnc = "";
      setPayload.paymentSecretKeyHint = "";
      secretAction = "cleared";
    } else if (incomingSecret) {
      if (!canEncryptSecrets()) {
        return res.status(400).json({
          ok: false,
          error: "Set JWT_SECRET or COIN_CONFIG_SECRET on the server before saving a secret key.",
        });
      }
      setPayload.paymentSecretKeyEnc = encryptSecret(incomingSecret);
      setPayload.paymentSecretKeyHint = maskSecret(incomingSecret);
      secretAction = "updated";
    } else if (existingDoc) {
      setPayload.paymentSecretKeyEnc = existingDoc.paymentSecretKeyEnc || "";
      setPayload.paymentSecretKeyHint = existingDoc.paymentSecretKeyHint || "";
    }

    await CoinConfig.findOneAndUpdate(
      { key: "default" },
      { $set: setPayload },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    invalidateCoinConfigCache();

    writeAuditLog({
      event: "coins_config_update",
      actor: req.adminSession?.username || "admin",
      ip: req.ip || "unknown",
      collectionName: "CoinConfig",
      documentId: "default",
      detail: `Updated coin rules, ${packages.filter((p) => p.active !== false).length} active packs (${currency}), secret=${secretAction}`,
    });

    const refreshed = await getEffectiveCoinConfig({ forceFresh: true });
    return res.json({
      ok: true,
      secretAction,
      config: {
        currency: refreshed.currency,
        interestCostCoins: refreshed.interestCostCoins,
        dmUnlockCostCoins: refreshed.dmUnlockCostCoins,
        initialFreeInterests: refreshed.initialFreeInterests,
        dailyFreeInterests: refreshed.dailyFreeInterests,
        initialFreeNewContacts: refreshed.initialFreeNewContacts,
        dailyFreeNewContacts: refreshed.dailyFreeNewContacts,
        packages: refreshed.packages,
        hasSecretKey: Boolean(refreshed.secretKey),
        secretSource: refreshed.secretSource,
        secretHint: refreshed.secretHint,
        publicKey: refreshed.publicKey,
        callbackUrl: refreshed.callbackUrl,
        checkoutEnabled: refreshed.checkoutEnabled,
        canSaveSecrets: canEncryptSecrets(),
        webhookUrl: getWebhookUrlFromReq(req),
        updatedAt: refreshed.updatedAt,
        updatedBy: refreshed.updatedBy,
      },
    });
  } catch (err) {
    console.error("[adminCoins] updateAdminCoinsConfig error:", err);
    return res.status(500).json({ ok: false, error: "Could not save coin settings." });
  }
}
