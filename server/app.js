import { randomUUID, createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import Razorpay from "razorpay";
import {
  findOrderById,
  findOrderByRazorpayId,
  getOrderItems,
  insertPendingOrder,
  markOrderPaid
} from "./database.js";
import { calculateCheckout, RequestError, signatureMatches, validateAddress } from "./checkout.js";
import { createOrderNotifier } from "./notifications.js";

const distPath = join(process.cwd(), "dist");

export function createApp({
  db,
  env = process.env,
  notifyOrder,
  razorpayFactory = () => new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET
  })
}) {
  const app = express();
  const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  const paymentMode = env.PAYMENT_MODE === "mock"
    ? env.NODE_ENV === "development" ? "mock" : "disabled"
    : env.PAYMENT_MODE === "razorpay" && razorpayConfigured ? "razorpay" : "disabled";
  const paymentEnabled = paymentMode !== "disabled";
  const sendOrderNotification = notifyOrder || createOrderNotifier({ db, env });
  async function notifyOwner(orderId) {
    try {
      return await sendOrderNotification(orderId);
    } catch (error) {
      console.error(`Order notification failed for ${orderId}:`, error.message);
      return false;
    }
  }
  const paymentLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many checkout attempts. Please wait a moment and try again." }
  });

  app.disable("x-powered-by");
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://checkout.razorpay.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        imgSrc: ["'self'", "data:", "https://images.unsplash.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        connectSrc: ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com"],
        frameSrc: ["https://api.razorpay.com", "https://checkout.razorpay.com"],
        formAction: ["'self'", "https://api.razorpay.com"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        upgradeInsecureRequests: null
      }
    }
  }));

  app.post("/api/payment/webhook", express.raw({ type: "application/json", limit: "32kb" }), async (req, res) => {
    if (paymentMode !== "razorpay") {
      return res.status(404).json({ error: "Razorpay webhook is not enabled." });
    }
    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      return res.status(503).json({ error: "Payment webhook is not configured." });
    }
    const signature = req.get("x-razorpay-signature");
    if (!Buffer.isBuffer(req.body) ||
        !signatureMatches(req.body, signature, env.RAZORPAY_WEBHOOK_SECRET)) {
      return res.status(400).json({ error: "Invalid webhook signature." });
    }

    let event;
    try {
      event = JSON.parse(req.body.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "Invalid webhook payload." });
    }

    if (event.event === "payment.captured") {
      const payment = event.payload?.payment?.entity;
      const order = payment?.order_id && findOrderByRazorpayId(db, payment.order_id);
      if (!order || typeof payment.id !== "string" || payment.status !== "captured" ||
          payment.amount !== order.amount || payment.currency !== "INR") {
        return res.status(400).json({ error: "Payment does not match a pending Sumrea order." });
      }
      if (order.status !== "paid") {
        markOrderPaid(db, { id: order.id, paymentId: payment.id, updatedAt: new Date().toISOString() });
      }
      await notifyOwner(order.id);
    }
    return res.status(200).json({ received: true });
  });

  app.use(express.json({ limit: "32kb" }));

  app.get("/api/payment/config", (_req, res) => {
    res.json({
      enabled: paymentEnabled,
      mode: paymentMode,
      keyId: paymentMode === "razorpay" ? env.RAZORPAY_KEY_ID : null
    });
  });

  app.post("/api/payment/orders", paymentLimiter, async (req, res) => {
    if (!paymentEnabled) {
      return res.status(503).json({ error: "Online payment is not configured on this server yet." });
    }

    try {
      const address = validateAddress(req.body?.address);
      const checkout = calculateCheckout(req.body?.items);
      const localOrderId = randomUUID();
      const created = paymentMode === "mock"
        ? {
          id: `mock_order_${randomUUID().replaceAll("-", "")}`,
          amount: checkout.amountPaise,
          currency: "INR"
        }
        : await razorpayFactory().orders.create({
          amount: checkout.amountPaise,
          currency: "INR",
          receipt: localOrderId.replaceAll("-", ""),
          notes: { sumrea_order_id: localOrderId }
        });

      if (created.amount !== checkout.amountPaise || created.currency !== "INR" || !created.id) {
        throw new RequestError(502, "The payment provider returned an unexpected order.");
      }

      insertPendingOrder(db, {
        id: localOrderId,
        razorpayOrderId: created.id,
        amount: checkout.amountPaise,
        ...address,
        createdAt: new Date().toISOString(),
        items: checkout.items
      });

      return res.status(201).json({
        orderId: localOrderId,
        razorpayOrderId: created.id,
        amount: created.amount,
        currency: created.currency,
        keyId: paymentMode === "razorpay" ? env.RAZORPAY_KEY_ID : null,
        mode: paymentMode
      });
    } catch (error) {
      if (error instanceof RequestError) {
        return res.status(error.status).json({ error: error.message });
      }
      console.error("Could not create checkout order:", error);
      return res.status(502).json({ error: "We couldn't start secure checkout. Please try again." });
    }
  });

  app.post("/api/payment/verify", paymentLimiter, async (req, res) => {
    if (paymentMode !== "razorpay") {
      return res.status(503).json({ error: "Online payment is not configured on this server yet." });
    }

    const paymentId = req.body?.razorpay_payment_id;
    const razorpayOrderId = req.body?.razorpay_order_id;
    const signature = req.body?.razorpay_signature;
    if (![paymentId, razorpayOrderId].every((value) => typeof value === "string" && value.length <= 100)) {
      return res.status(400).json({ error: "Payment details are incomplete." });
    }

    const order = findOrderByRazorpayId(db, razorpayOrderId);
    if (!order) return res.status(404).json({ error: "We couldn't find this order." });
    if (!signatureMatches(`${razorpayOrderId}|${paymentId}`, signature, env.RAZORPAY_KEY_SECRET)) {
      return res.status(400).json({ error: "Payment signature could not be verified." });
    }
    if (order.status === "paid" && order.razorpay_payment_id === paymentId) {
      const notificationSent = await notifyOwner(order.id);
      return res.json({ orderId: order.id, status: order.status, notificationSent });
    }
    if (order.status === "paid") {
      return res.status(409).json({ error: "This order has already been paid." });
    }

    try {
      const payment = await razorpayFactory().payments.fetch(paymentId);
      if (
        payment.order_id !== order.razorpay_order_id ||
        payment.amount !== order.amount ||
        payment.currency !== order.currency ||
        payment.status !== "captured"
      ) {
        return res.status(409).json({ error: "Payment is not captured for this order yet." });
      }
      const changed = markOrderPaid(db, { id: order.id, paymentId, updatedAt: new Date().toISOString() });
      const latestOrder = findOrderByRazorpayId(db, razorpayOrderId);
      if (!changed && latestOrder.razorpay_payment_id !== paymentId) {
        return res.status(409).json({ error: "This order has already been paid with another payment." });
      }
      const notificationSent = await notifyOwner(order.id);
      return res.json({ orderId: order.id, status: "paid", notificationSent });
    } catch (error) {
      console.error("Could not verify Razorpay payment:", error);
      return res.status(502).json({ error: "We couldn't confirm the payment. Please contact support before trying again." });
    }
  });

  app.post("/api/payment/mock/complete", paymentLimiter, async (req, res) => {
    if (paymentMode !== "mock") {
      return res.status(404).json({ error: "Test payment mode is not enabled." });
    }
    const orderId = req.body?.orderId;
    if (typeof orderId !== "string" || orderId.length > 50) {
      return res.status(400).json({ error: "A valid test order ID is required." });
    }
    const order = findOrderById(db, orderId);
    if (!order) return res.status(404).json({ error: "Test order not found." });
    if (order.status === "paid") {
      const notificationSent = await notifyOwner(order.id);
      return res.json({ orderId: order.id, status: order.status, notificationSent });
    }

    const paymentId = `mock_payment_${randomUUID().replaceAll("-", "")}`;
    markOrderPaid(db, { id: order.id, paymentId, updatedAt: new Date().toISOString() });
    const notificationSent = await notifyOwner(order.id);
    return res.json({ orderId: order.id, status: "paid", notificationSent });
  });

  app.get("/api/orders/:id", (req, res) => {
    const order = findOrderById(db, req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found." });
    return res.json({
      id: order.id,
      status: order.status === "paid" ? "paid" : "payment_pending",
      amount: order.amount,
      currency: order.currency,
      createdAt: order.created_at,
      items: getOrderItems(db, order.id)
    });
  });

  app.use("/api", (_req, res) => res.status(404).json({ error: "API endpoint not found." }));

  if (existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => res.sendFile(join(distPath, "index.html")));
  }

  app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      return res.status(400).json({ error: "Request body must be valid JSON." });
    }
    console.error("Unhandled server error:", error);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}
