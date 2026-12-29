import express from "express";
import { authenticate } from "../middlewares/validations.js";
import { globalLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  checkDmAccessStatusApi,
  getTransactionsApi,
  getWalletApi,
  handlePaystackWebhook,
  initializePaystackPurchase,
  renderCoinsPage,
  unlockDmApi,
  verifyPaystackPurchase,
} from "../Controllers/coinsController.js";

const coinsRouter = express.Router();

// Paystack server-to-server webhook (verified via HMAC-SHA512 x-paystack-signature on raw body)
coinsRouter.post("/api/coins/paystack/webhook", handlePaystackWebhook);

coinsRouter.use(globalLimiter);

coinsRouter.get("/coins", authenticate, renderCoinsPage);
coinsRouter.get("/api/coins/wallet", authenticate, getWalletApi);
coinsRouter.get("/api/coins/transactions", authenticate, getTransactionsApi);
coinsRouter.get("/api/coins/dm-access", authenticate, checkDmAccessStatusApi);
coinsRouter.post("/api/coins/checkout/start", writeLimiter, authenticate, initializePaystackPurchase);
coinsRouter.post("/api/coins/checkout/confirm", writeLimiter, authenticate, verifyPaystackPurchase);
coinsRouter.post("/api/coins/paystack/initialize", writeLimiter, authenticate, initializePaystackPurchase);
coinsRouter.post("/api/coins/paystack/verify", writeLimiter, authenticate, verifyPaystackPurchase);
coinsRouter.post("/api/coins/unlock-dm", writeLimiter, authenticate, unlockDmApi);

export { coinsRouter };
export default coinsRouter;
