import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { calculateCheckout, RequestError, signatureMatches, validateAddress } from "../server/checkout.js";
import { createApp } from "../server/app.js";
import {
  findOrderById,
  insertPendingOrder,
  markOrderPaid,
  openDatabase
} from "../server/database.js";
import { createOrderNotifier } from "../server/notifications.js";

const validAddress = {
  fullName: "Aarav Sharma",
  email: "aarav@example.com",
  phone: "9876543210",
  addressLine1: "12 Garden Road",
  addressLine2: "",
  city: "Pune",
  state: "Maharashtra",
  postalCode: "411001"
};

test("checkout prices products on the server and applies delivery consistently", () => {
  const belowFreeShipping = calculateCheckout([{ id: "morning-light", quantity: 1 }]);
  assert.equal(belowFreeShipping.subtotal, 1190);
  assert.equal(belowFreeShipping.shipping, 99);
  assert.equal(belowFreeShipping.amountPaise, 128900);

  const freeShipping = calculateCheckout([{ id: "after-hours", quantity: 2 }]);
  assert.equal(freeShipping.subtotal, 2580);
  assert.equal(freeShipping.shipping, 0);
  assert.equal(freeShipping.amountPaise, 258000);
});

test("address validation normalizes contact data and rejects invalid Indian PIN codes", () => {
  assert.equal(validateAddress({ ...validAddress, email: " AARAV@example.com " }).email, "aarav@example.com");
  assert.throws(
    () => validateAddress({ ...validAddress, postalCode: "123" }),
    (error) => error instanceof RequestError && error.status === 400
  );
  assert.throws(
    () => validateAddress({ ...validAddress, phone: "12345" }),
    (error) => error instanceof RequestError && error.status === 400
  );
});

test("payment signatures require the exact HMAC and reject malformed signatures", () => {
  const secret = "local-test-secret";
  const payload = "order_test_123|pay_test_456";
  const signature = createHmac("sha256", secret).update(payload).digest("hex");
  assert.equal(signatureMatches(payload, signature, secret), true);
  assert.equal(signatureMatches(`${payload}!`, signature, secret), false);
  assert.equal(signatureMatches(payload, "not-a-signature", secret), false);
});

async function startTestServer(t, options) {
  const db = openDatabase(":memory:");
  const server = createApp({ db, ...options }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    db.close();
  });
  return { db, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

test("checkout creates an address-bearing order, verifies payment, and exposes no delivery PII", async (t) => {
  const secret = "local-test-secret";
  const razorpayOrderId = "order_test_123";
  const paymentId = "pay_test_456";
  const razorpay = {
    orders: {
      create: async ({ amount, currency }) => {
        assert.equal(amount, 128900);
        assert.equal(currency, "INR");
        return { id: razorpayOrderId, amount, currency };
      }
    },
    payments: {
      fetch: async () => ({
        id: paymentId,
        order_id: razorpayOrderId,
        amount: 128900,
        currency: "INR",
        status: "captured"
      })
    }
  };
  const { db, baseUrl } = await startTestServer(t, {
    env: { PAYMENT_MODE: "razorpay", RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: secret },
    notifyOrder: async () => true,
    razorpayFactory: () => razorpay
  });

  const createResponse = await fetch(`${baseUrl}/api/payment/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ id: "morning-light", quantity: 1 }],
      address: validAddress
    })
  });
  assert.equal(createResponse.status, 201);
  const createdOrder = await createResponse.json();
  const storedPending = findOrderById(db, createdOrder.orderId);
  assert.equal(storedPending.address_line1, validAddress.addressLine1);
  assert.equal(storedPending.amount, 128900);

  const signature = createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${paymentId}`)
    .digest("hex");
  const verifyResponse = await fetch(`${baseUrl}/api/payment/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature
    })
  });
  assert.equal(verifyResponse.status, 200);
  assert.equal((await verifyResponse.json()).status, "paid");

  const confirmationResponse = await fetch(`${baseUrl}/api/orders/${createdOrder.orderId}`);
  const confirmation = await confirmationResponse.json();
  assert.equal(confirmation.status, "paid");
  assert.equal(confirmation.amount, 128900);
  assert.equal(confirmation.items[0].name, "Morning Light");
  assert.equal("email" in confirmation, false);
  assert.equal("address_line1" in confirmation, false);
});

test("the API refuses payment creation without merchant credentials", async (t) => {
  const { baseUrl } = await startTestServer(t, { env: {} });
  const config = await fetch(`${baseUrl}/api/payment/config`);
  assert.deepEqual(await config.json(), { enabled: false, mode: "disabled", keyId: null });

  const response = await fetch(`${baseUrl}/api/payment/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: [{ id: "morning-light", quantity: 1 }], address: validAddress })
  });
  assert.equal(response.status, 503);
});

test("development mock checkout completes without contacting Razorpay", async (t) => {
  const sentOrders = [];
  const { baseUrl } = await startTestServer(t, {
    env: { NODE_ENV: "development", PAYMENT_MODE: "mock" },
    notifyOrder: async (orderId) => {
      sentOrders.push(orderId);
      return true;
    },
    razorpayFactory: () => {
      throw new Error("Razorpay must not be called in mock mode.");
    }
  });

  const config = await fetch(`${baseUrl}/api/payment/config`);
  assert.deepEqual(await config.json(), { enabled: true, mode: "mock", keyId: null });
  const createResponse = await fetch(`${baseUrl}/api/payment/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ id: "morning-light", quantity: 1 }],
      address: validAddress
    })
  });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 201);
  assert.equal(created.mode, "mock");

  const paymentResponse = await fetch(`${baseUrl}/api/payment/mock/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId: created.orderId })
  });
  assert.equal(paymentResponse.status, 200);
  assert.equal((await paymentResponse.json()).status, "paid");
  assert.deepEqual(sentOrders, [created.orderId]);
});

test("mock payments stay disabled outside the development environment", async (t) => {
  const { baseUrl } = await startTestServer(t, {
    env: { NODE_ENV: "production", PAYMENT_MODE: "mock" }
  });
  const response = await fetch(`${baseUrl}/api/payment/config`);
  assert.deepEqual(await response.json(), { enabled: false, mode: "disabled", keyId: null });
});

test("owner notification emails include delivery details and send only once", async (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const id = "test-order-1";
  insertPendingOrder(db, {
    id,
    razorpayOrderId: "mock_order_test",
    amount: 128900,
    ...validAddress,
    createdAt: new Date().toISOString(),
    items: [{
      productId: "morning-light",
      productName: "Morning Light",
      unitPrice: 1190,
      quantity: 1
    }]
  });
  markOrderPaid(db, { id, paymentId: "mock_payment_test", updatedAt: new Date().toISOString() });
  const delivered = [];
  const send = createOrderNotifier({
    db,
    env: {
      ORDER_NOTIFICATION_EMAIL: "owner@example.com",
      SMTP_USER: "sender@example.com"
    },
    transporter: { sendMail: async (message) => delivered.push(message) }
  });

  assert.equal(await send(id), true);
  assert.equal(await send(id), false);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].to, "owner@example.com");
  assert.match(delivered[0].text, /12 Garden Road/);
  assert.match(delivered[0].text, /Morning Light × 1/);
});
