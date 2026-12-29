import crypto from "crypto";

export const INITIAL_FREE_INTERESTS = 5;
export const DAILY_FREE_INTERESTS = 1;
export const INITIAL_FREE_NEW_CONTACTS = 1;
export const DAILY_FREE_NEW_CONTACTS = 0;
export const INTEREST_COST_COINS = 1;
export const DM_UNLOCK_COST_COINS = 3;
export const DEFAULT_TIMEZONE = "Africa/Nairobi";
export const DEFAULT_CURRENCY = "KES";

export const COIN_PACKAGES = Object.freeze([
  Object.freeze({
    id: "starter_10",
    name: "Starter",
    coins: 10,
    amountMajor: 50,
    amountMinor: 5000,
    badge: "",
    tagline: "3 first chats",
    active: true,
    sortOrder: 0,
  }),
  Object.freeze({
    id: "campus_30",
    name: "Popular",
    coins: 30,
    amountMajor: 130,
    amountMinor: 13000,
    badge: "Most Picked",
    tagline: "10 first chats",
    active: true,
    sortOrder: 1,
  }),
  Object.freeze({
    id: "social_75",
    name: "Social",
    coins: 75,
    amountMajor: 300,
    amountMinor: 30000,
    badge: "",
    tagline: "25 first chats",
    active: true,
    sortOrder: 2,
  }),
  Object.freeze({
    id: "pro_200",
    name: "VIP",
    coins: 200,
    amountMajor: 700,
    amountMinor: 70000,
    badge: "Best Deal",
    tagline: "66 first chats",
    active: true,
    sortOrder: 3,
  }),
]);

export function sanitizePackageId(raw = "", fallback = "pack") {
  const clean = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return clean || `${fallback}_${crypto.randomBytes(2).toString("hex")}`;
}

export function normalizeCoinPackages(list = [], { dmUnlockCostCoins = DM_UNLOCK_COST_COINS } = {}) {
  const src = Array.isArray(list) && list.length > 0 ? list : COIN_PACKAGES;
  const dmCost = Math.max(1, Math.floor(Number(dmUnlockCostCoins) || DM_UNLOCK_COST_COINS));
  const seenIds = new Set();
  const normalized = [];

  src.forEach((raw, idx) => {
    if (!raw || typeof raw !== "object") return;
    const coins = Math.max(1, Math.min(100000, Math.floor(Number(raw.coins) || 0)));
    const amountMajorRaw = Number(raw.amountMajor);
    const amountMajor =
      Number.isFinite(amountMajorRaw) && amountMajorRaw > 0
        ? Math.round(amountMajorRaw * 100) / 100
        : 0;
    if (!coins || !amountMajor) return;

    let id = sanitizePackageId(raw.id || `${raw.name || "pack"}_${coins}`, `pack_${idx + 1}`);
    while (seenIds.has(id)) {
      id = `${id}_${idx + 1}`;
    }
    seenIds.add(id);

    const name = String(raw.name || `${coins} Coins`).trim().slice(0, 32) || `${coins} Coins`;
    const badge = String(raw.badge || "").trim().slice(0, 20);
    const taglineRaw = String(raw.tagline || "").trim().slice(0, 48);
    const autoChats = Math.max(1, Math.floor(coins / dmCost));
    const tagline = taglineRaw || `${autoChats} first chat${autoChats === 1 ? "" : "s"}`;

    normalized.push({
      id,
      name,
      coins,
      amountMajor,
      amountMinor: Math.round(amountMajor * 100),
      badge,
      tagline,
      active: raw.active !== false,
      sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Math.floor(Number(raw.sortOrder)) : idx,
    });
  });

  if (!normalized.length) return COIN_PACKAGES.map((p) => ({ ...p }));
  normalized.sort((a, b) => a.sortOrder - b.sortOrder || a.coins - b.coins);

  // Compute savings percent compared to the highest per-coin rate among active packs
  const activeRates = normalized
    .filter((p) => p.active && p.coins > 0 && p.amountMajor > 0)
    .map((p) => p.amountMajor / p.coins);
  const baseRate = activeRates.length ? Math.max(...activeRates) : 0;

  return normalized.map((p) => {
    const rate = p.coins > 0 ? p.amountMajor / p.coins : 0;
    const savingsPct =
      baseRate > 0 && rate > 0 && rate < baseRate
        ? Math.max(0, Math.round(((baseRate - rate) / baseRate) * 100))
        : 0;
    return { ...p, pricePerCoin: Math.round(rate * 100) / 100, savingsPct };
  });
}

export function buildDefaultCoinConfig(currency = DEFAULT_CURRENCY) {
  return {
    currency: getCurrencyCode(currency),
    interestCostCoins: INTEREST_COST_COINS,
    dmUnlockCostCoins: DM_UNLOCK_COST_COINS,
    initialFreeInterests: INITIAL_FREE_INTERESTS,
    dailyFreeInterests: DAILY_FREE_INTERESTS,
    initialFreeNewContacts: INITIAL_FREE_NEW_CONTACTS,
    dailyFreeNewContacts: DAILY_FREE_NEW_CONTACTS,
    packages: normalizeCoinPackages(COIN_PACKAGES, { dmUnlockCostCoins: DM_UNLOCK_COST_COINS }),
  };
}

export function getCurrencyCode(rawCurrency = "") {
  const clean = String(rawCurrency || DEFAULT_CURRENCY).trim().toUpperCase();
  return /^[A-Z]{3}$/.test(clean) ? clean : DEFAULT_CURRENCY;
}

export function getLocalDateKey(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const safeDate = date instanceof Date ? date : new Date(date);
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: String(timeZone || DEFAULT_TIMEZONE).trim() || DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(safeDate);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fall back to UTC YYYY-MM-DD
  }
  return safeDate.toISOString().slice(0, 10);
}

export function normalizeContactKey(username = "") {
  return String(username || "").trim().toLowerCase();
}

export function resolvePackageById(packageId = "", packages = COIN_PACKAGES) {
  const id = String(packageId || "").trim();
  const list = Array.isArray(packages) && packages.length ? packages : COIN_PACKAGES;
  return list.find((pkg) => pkg && pkg.id === id && pkg.active !== false) || null;
}

export function getDailyInterestRemaining(
  lastDailyFreeInterestDate = "",
  todayKey = getLocalDateKey(),
  dailyLimit = DAILY_FREE_INTERESTS,
) {
  const limit = Math.max(0, Math.floor(Number(dailyLimit ?? DAILY_FREE_INTERESTS) || 0));
  if (limit <= 0) return 0;
  return String(lastDailyFreeInterestDate || "").trim() === String(todayKey || "").trim()
    ? 0
    : limit;
}

export function computeWalletSummary(
  userDoc = {},
  todayKey = getLocalDateKey(),
  currency = DEFAULT_CURRENCY,
  rules = {},
) {
  const initFreeInterests = Math.max(
    0,
    Math.floor(Number(rules?.initialFreeInterests ?? INITIAL_FREE_INTERESTS) || 0),
  );
  const dailyFreeInterests = Math.max(
    0,
    Math.floor(Number(rules?.dailyFreeInterests ?? DAILY_FREE_INTERESTS) || 0),
  );
  const initFreeContacts = Math.max(
    0,
    Math.floor(Number(rules?.initialFreeNewContacts ?? INITIAL_FREE_NEW_CONTACTS) || 0),
  );
  const dailyFreeNewContacts = Math.max(
    0,
    Math.floor(Number(rules?.dailyFreeNewContacts ?? DAILY_FREE_NEW_CONTACTS) || 0),
  );
  const interestCostCoins = Math.max(
    0,
    Math.floor(Number(rules?.interestCostCoins ?? INTEREST_COST_COINS) || 0),
  );
  const dmUnlockCostCoins = Math.max(
    0,
    Math.floor(Number(rules?.dmUnlockCostCoins ?? DM_UNLOCK_COST_COINS) || 0),
  );

  const coins = Math.max(0, Math.floor(Number(userDoc?.coins ?? 0) || 0));
  const freeInterestCredits = Math.max(
    0,
    Math.floor(
      Number(
        userDoc?.freeInterestCredits !== undefined
          ? userDoc.freeInterestCredits
          : initFreeInterests,
      ) || 0,
    ),
  );
  const dailyFreeInterestRemaining = getDailyInterestRemaining(
    userDoc?.lastDailyFreeInterestDate,
    todayKey,
    dailyFreeInterests,
  );
  const freeNewContactCredits = Math.max(
    0,
    Math.floor(
      Number(
        userDoc?.freeNewContactCredits !== undefined
          ? userDoc.freeNewContactCredits
          : initFreeContacts,
      ) || 0,
    ),
  );
  const unlockedContactsCount = Array.isArray(userDoc?.unlockedContacts)
    ? userDoc.unlockedContacts.filter(Boolean).length
    : 0;

  return {
    coins,
    freeInterestCredits,
    initialFreeInterests: initFreeInterests,
    dailyFreeInterests,
    dailyFreeInterestRemaining,
    totalFreeInterestsAvailable: freeInterestCredits + dailyFreeInterestRemaining,
    freeNewContactCredits,
    initialFreeNewContacts: initFreeContacts,
    dailyFreeNewContacts,
    unlockedContactsCount,
    interestCostCoins,
    dmUnlockCostCoins,
    currency: getCurrencyCode(currency),
    todayKey,
  };
}

export function decideInterestCharge(userState = {}, todayKey = getLocalDateKey()) {
  const coins = Math.max(0, Math.floor(Number(userState?.coins ?? 0) || 0));
  const freeInterestCredits = Math.max(
    0,
    Math.floor(
      Number(
        userState?.freeInterestCredits !== undefined
          ? userState.freeInterestCredits
          : INITIAL_FREE_INTERESTS,
      ) || 0,
    ),
  );
  const lastDaily = String(userState?.lastDailyFreeInterestDate || "").trim();

  if (freeInterestCredits > 0) {
    return {
      allowed: true,
      chargeType: "free_signup",
      coinCost: 0,
      nextState: {
        coins,
        freeInterestCredits: freeInterestCredits - 1,
        lastDailyFreeInterestDate: lastDaily,
      },
      message: `Used 1 welcome free interest (${freeInterestCredits - 1} left).`,
    };
  }

  if (getDailyInterestRemaining(lastDaily, todayKey) > 0) {
    return {
      allowed: true,
      chargeType: "free_daily",
      coinCost: 0,
      nextState: {
        coins,
        freeInterestCredits: 0,
        lastDailyFreeInterestDate: todayKey,
      },
      message: "Used your 1 free daily interest.",
    };
  }

  if (coins >= INTEREST_COST_COINS) {
    return {
      allowed: true,
      chargeType: "coins",
      coinCost: INTEREST_COST_COINS,
      nextState: {
        coins: coins - INTEREST_COST_COINS,
        freeInterestCredits: 0,
        lastDailyFreeInterestDate: lastDaily,
      },
      message: `Used ${INTEREST_COST_COINS} MMUN Coin.`,
    };
  }

  return {
    allowed: false,
    chargeType: null,
    coinCost: INTEREST_COST_COINS,
    nextState: {
      coins,
      freeInterestCredits: 0,
      lastDailyFreeInterestDate: lastDaily,
    },
    reason: "INSUFFICIENT_COINS",
    message: `You've used today's free interest. Sending another interest costs ${INTEREST_COST_COINS} coin.`,
  };
}

export function decideDmUnlockCharge(
  userState = {},
  targetUsername = "",
  relation = {},
) {
  const targetKey = normalizeContactKey(targetUsername);
  const unlockedList = Array.isArray(userState?.unlockedContacts)
    ? userState.unlockedContacts.map(normalizeContactKey).filter(Boolean)
    : [];
  const coins = Math.max(0, Math.floor(Number(userState?.coins ?? 0) || 0));
  const freeNewContactCredits = Math.max(
    0,
    Math.floor(
      Number(
        userState?.freeNewContactCredits !== undefined
          ? userState.freeNewContactCredits
          : INITIAL_FREE_NEW_CONTACTS,
      ) || 0,
    ),
  );

  if (
    relation?.isAcceptedInterest ||
    relation?.hasPriorMessages ||
    (targetKey && unlockedList.includes(targetKey))
  ) {
    return {
      allowed: true,
      alreadyUnlocked: true,
      chargeType: "existing_contact",
      coinCost: 0,
      nextState: { coins, freeNewContactCredits, unlockedContacts: unlockedList },
    };
  }

  if (freeNewContactCredits > 0) {
    return {
      allowed: true,
      alreadyUnlocked: false,
      chargeType: "free_new_contact",
      coinCost: 0,
      nextState: {
        coins,
        freeNewContactCredits: freeNewContactCredits - 1,
        unlockedContacts: targetKey ? [...unlockedList, targetKey] : unlockedList,
      },
      message: "Used your 1 free new-contact message unlock.",
    };
  }

  if (coins >= DM_UNLOCK_COST_COINS) {
    return {
      allowed: true,
      alreadyUnlocked: false,
      chargeType: "coins",
      coinCost: DM_UNLOCK_COST_COINS,
      nextState: {
        coins: coins - DM_UNLOCK_COST_COINS,
        freeNewContactCredits: 0,
        unlockedContacts: targetKey ? [...unlockedList, targetKey] : unlockedList,
      },
      message: `Unlocked chat for ${DM_UNLOCK_COST_COINS} MMUN Coins.`,
    };
  }

  return {
    allowed: false,
    alreadyUnlocked: false,
    chargeType: null,
    coinCost: DM_UNLOCK_COST_COINS,
    nextState: { coins, freeNewContactCredits: 0, unlockedContacts: unlockedList },
    reason: "INSUFFICIENT_COINS",
    message: `Messaging a new non-contact costs ${DM_UNLOCK_COST_COINS} coins. Top up your wallet to continue.`,
  };
}

export function buildPaystackReference(username = "", nowMs = Date.now(), randomHex = "") {
  const safeUser = String(username || "user")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12) || "user";
  const rand = String(randomHex || crypto.randomBytes(4).toString("hex"))
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 12);
  return `mmun_${safeUser}_${Math.floor(Number(nowMs) || Date.now())}_${rand}`;
}

export function verifyPaystackWebhookSignature(rawBody, signatureHeader = "", secretKey = "") {
  const secret = String(secretKey || "").trim();
  const sig = String(signatureHeader || "").trim().toLowerCase();
  if (!secret || !sig || rawBody == null) return false;
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const expected = crypto
    .createHmac("sha512", secret)
    .update(payload)
    .digest("hex")
    .toLowerCase();
  if (expected.length !== sig.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(sig, "utf8"));
  } catch {
    return false;
  }
}

export function validateVerifiedPaystackPayload(txData = {}, expectedTx = {}) {
  if (!txData || typeof txData !== "object") {
    return { valid: false, reason: "missing_payload" };
  }
  const status = String(txData.status || "").trim().toLowerCase();
  if (status !== "success") {
    return { valid: false, reason: status === "abandoned" || status === "failed" ? status : "not_success" };
  }
  const expectedRef = String(expectedTx.reference || "").trim();
  const gotRef = String(txData.reference || "").trim();
  if (!expectedRef || gotRef !== expectedRef) {
    return { valid: false, reason: "reference_mismatch" };
  }
  const expectedCurrency = getCurrencyCode(expectedTx.currency);
  const gotCurrency = getCurrencyCode(txData.currency);
  if (gotCurrency !== expectedCurrency) {
    return { valid: false, reason: "currency_mismatch" };
  }
  const expectedAmount = Math.floor(Number(expectedTx.amountMinor || 0));
  const gotAmount = Math.floor(Number(txData.amount || 0));
  if (expectedAmount <= 0 || gotAmount < expectedAmount) {
    return { valid: false, reason: "amount_mismatch" };
  }
  return { valid: true, reason: "ok" };
}
