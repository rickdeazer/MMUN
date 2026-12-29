import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  COIN_PACKAGES,
  DM_UNLOCK_COST_COINS,
  INITIAL_FREE_INTERESTS,
  INITIAL_FREE_NEW_CONTACTS,
  INTEREST_COST_COINS,
  buildPaystackReference,
  computeWalletSummary,
  decideDmUnlockCharge,
  decideInterestCharge,
  getDailyInterestRemaining,
  getLocalDateKey,
  normalizeCoinPackages,
  resolvePackageById,
  validateVerifiedPaystackPayload,
  verifyPaystackWebhookSignature,
} from "./coinRules.js";
import { decryptSecret, encryptSecret, maskSecret } from "./secretBox.js";

test("new account summary exposes 5 welcome free interests, 1 daily free, 1 free new contact, 0 coins", () => {
  const summary = computeWalletSummary(
    {
      coins: 0,
      freeInterestCredits: INITIAL_FREE_INTERESTS,
      freeNewContactCredits: INITIAL_FREE_NEW_CONTACTS,
      lastDailyFreeInterestDate: "",
      unlockedContacts: [],
    },
    "2026-12-28",
    "KES",
  );
  assert.equal(summary.coins, 0);
  assert.equal(summary.freeInterestCredits, 5);
  assert.equal(summary.dailyFreeInterestRemaining, 1);
  assert.equal(summary.totalFreeInterestsAvailable, 6);
  assert.equal(summary.freeNewContactCredits, 1);
  assert.equal(summary.dailyFreeNewContacts, 0);
  assert.equal(summary.interestCostCoins, INTEREST_COST_COINS);
  assert.equal(summary.dmUnlockCostCoins, DM_UNLOCK_COST_COINS);
});

test("interest charging consumes 5 welcome credits first, then 1 daily free, then 1 coin, then blocks", () => {
  let state = { coins: 1, freeInterestCredits: 5, lastDailyFreeInterestDate: "" };
  for (let i = 0; i < 5; i += 1) {
    const res = decideInterestCharge(state, "2026-12-28");
    assert.equal(res.allowed, true);
    assert.equal(res.chargeType, "free_signup");
    assert.equal(res.coinCost, 0);
    state = res.nextState;
  }
  assert.equal(state.freeInterestCredits, 0);

  // Next interest uses the 1 daily free credit
  const daily = decideInterestCharge(state, "2026-12-28");
  assert.equal(daily.allowed, true);
  assert.equal(daily.chargeType, "free_daily");
  assert.equal(daily.nextState.lastDailyFreeInterestDate, "2026-12-28");
  state = daily.nextState;

  // Next interest on same day costs 1 coin
  const paid = decideInterestCharge(state, "2026-12-28");
  assert.equal(paid.allowed, true);
  assert.equal(paid.chargeType, "coins");
  assert.equal(paid.coinCost, 1);
  assert.equal(paid.nextState.coins, 0);
  state = paid.nextState;

  // No coins and daily already used -> blocked
  const blocked = decideInterestCharge(state, "2026-12-28");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, "INSUFFICIENT_COINS");

  // Next calendar day restores the 1 daily free interest
  assert.equal(getDailyInterestRemaining(state.lastDailyFreeInterestDate, "2026-12-29"), 1);
  const nextDay = decideInterestCharge(state, "2026-12-29");
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.chargeType, "free_daily");
});

test("DM gating allows existing contacts freely, first new non-contact free, then 3 coins per new non-contact", () => {
  const existing = decideDmUnlockCharge(
    { coins: 0, freeNewContactCredits: 0, unlockedContacts: [] },
    "alice",
    { isAcceptedInterest: true, hasPriorMessages: false },
  );
  assert.equal(existing.allowed, true);
  assert.equal(existing.alreadyUnlocked, true);
  assert.equal(existing.chargeType, "existing_contact");

  const priorMsg = decideDmUnlockCharge(
    { coins: 0, freeNewContactCredits: 0, unlockedContacts: [] },
    "bob",
    { isAcceptedInterest: false, hasPriorMessages: true },
  );
  assert.equal(priorMsg.allowed, true);
  assert.equal(priorMsg.chargeType, "existing_contact");

  const alreadyUnlocked = decideDmUnlockCharge(
    { coins: 0, freeNewContactCredits: 0, unlockedContacts: ["Claire"] },
    "claire",
    { isAcceptedInterest: false, hasPriorMessages: false },
  );
  assert.equal(alreadyUnlocked.allowed, true);
  assert.equal(alreadyUnlocked.chargeType, "existing_contact");

  // First new non-contact consumes the 1 signup free contact
  const firstNew = decideDmUnlockCharge(
    { coins: 3, freeNewContactCredits: 1, unlockedContacts: [] },
    "dan",
    { isAcceptedInterest: false, hasPriorMessages: false },
  );
  assert.equal(firstNew.allowed, true);
  assert.equal(firstNew.chargeType, "free_new_contact");
  assert.equal(firstNew.nextState.freeNewContactCredits, 0);

  // Second new non-contact costs 3 coins
  const secondNew = decideDmUnlockCharge(firstNew.nextState, "eve", {
    isAcceptedInterest: false,
    hasPriorMessages: false,
  });
  assert.equal(secondNew.allowed, true);
  assert.equal(secondNew.chargeType, "coins");
  assert.equal(secondNew.coinCost, 3);
  assert.equal(secondNew.nextState.coins, 0);

  // Third new non-contact with 0 coins is blocked
  const blocked = decideDmUnlockCharge(secondNew.nextState, "frank", {
    isAcceptedInterest: false,
    hasPriorMessages: false,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, "INSUFFICIENT_COINS");
  assert.equal(blocked.coinCost, 3);
});

test("Paystack packages, reference formatting, webhook HMAC-SHA512, and verification payload checks", () => {
  const pkg = resolvePackageById("campus_30");
  assert.ok(pkg);
  assert.equal(pkg.coins, 30);
  assert.equal(resolvePackageById("nonexistent"), null);
  assert.ok(COIN_PACKAGES.every((p) => p.coins > 0 && p.amountMinor > 0));

  const ref = buildPaystackReference("Vanis User!", 1700000000000, "ab12cd34");
  assert.equal(ref, "mmun_vanisuser_1700000000000_ab12cd34");

  const body = JSON.stringify({ event: "charge.success", data: { reference: ref } });
  const secret = "test_secret_key_value";
  const goodSig = crypto.createHmac("sha512", secret).update(body).digest("hex");
  assert.equal(verifyPaystackWebhookSignature(body, goodSig, secret), true);
  assert.equal(verifyPaystackWebhookSignature(body, "0".repeat(goodSig.length), secret), false);
  assert.equal(verifyPaystackWebhookSignature(body, goodSig, "wrong_secret"), false);

  const expected = { reference: ref, currency: "KES", amountMinor: 13000 };
  assert.equal(
    validateVerifiedPaystackPayload(
      { status: "success", reference: ref, currency: "KES", amount: 13000 },
      expected,
    ).valid,
    true,
  );
  assert.equal(
    validateVerifiedPaystackPayload(
      { status: "success", reference: ref, currency: "KES", amount: 12999 },
      expected,
    ).valid,
    false,
  );
  assert.equal(
    validateVerifiedPaystackPayload(
      { status: "success", reference: ref, currency: "NGN", amount: 13000 },
      expected,
    ).valid,
    false,
  );
  assert.equal(
    validateVerifiedPaystackPayload(
      { status: "pending", reference: ref, currency: "KES", amount: 13000 },
      expected,
    ).valid,
    false,
  );
});

test("getLocalDateKey returns YYYY-MM-DD in Africa/Nairobi", () => {
  const key = getLocalDateKey(new Date("2026-12-28T22:30:00.000Z"), "Africa/Nairobi");
  assert.equal(key, "2026-12-29"); // UTC+3 crosses midnight
});

test("normalizeCoinPackages computes savings percent, filters inactive packs, and supports dynamic wallet rules", () => {
  const packs = normalizeCoinPackages(
    [
      { id: "mini", name: "Mini", coins: 10, amountMajor: 50, active: true, sortOrder: 0 },
      { id: "mega", name: "Mega", coins: 100, amountMajor: 400, active: true, sortOrder: 1 },
      { id: "hidden", name: "Hidden", coins: 50, amountMajor: 100, active: false, sortOrder: 2 },
    ],
    { dmUnlockCostCoins: 4 },
  );
  assert.equal(packs.length, 3);
  assert.equal(packs[0].savingsPct, 0);
  assert.equal(packs[1].savingsPct, 20);
  assert.equal(packs[1].tagline, "25 first chats");
  assert.equal(resolvePackageById("hidden", packs), null);
  assert.ok(resolvePackageById("mega", packs));

  const customSummary = computeWalletSummary(
    { coins: 5, lastDailyFreeInterestDate: "" },
    "2026-12-28",
    "NGN",
    {
      interestCostCoins: 2,
      dmUnlockCostCoins: 5,
      initialFreeInterests: 3,
      dailyFreeInterests: 2,
      initialFreeNewContacts: 2,
    },
  );
  assert.equal(customSummary.currency, "NGN");
  assert.equal(customSummary.interestCostCoins, 2);
  assert.equal(customSummary.dmUnlockCostCoins, 5);
  assert.equal(customSummary.freeInterestCredits, 3);
  assert.equal(customSummary.dailyFreeInterestRemaining, 2);
  assert.equal(customSummary.freeNewContactCredits, 2);
});

test("secretBox encrypts, decrypts, and masks payment secret keys cleanly", () => {
  const key = "unit-test-encryption-secret";
  const secret = "sk_live_example_1234567890abcdef";
  const enc = encryptSecret(secret, key);
  assert.notEqual(enc, secret);
  assert.ok(enc.startsWith("v1:"));
  assert.equal(decryptSecret(enc, key), secret);
  assert.equal(decryptSecret(enc, "wrong-key"), "");
  assert.equal(maskSecret(secret), "sk_live_••••cdef");
});
