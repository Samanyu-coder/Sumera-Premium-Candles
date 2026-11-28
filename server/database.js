import { chmodSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";

export function openDatabase(path = process.env.DATABASE_PATH || "data/sumrea.sqlite") {
  const resolvedPath = path === ":memory:" ? path : resolve(path);
  if (resolvedPath !== ":memory:") {
    mkdirSync(dirname(resolvedPath), { recursive: true, mode: 0o700 });
    if (resolvedPath === resolve("data/sumrea.sqlite")) {
      chmodSync(dirname(resolvedPath), 0o700);
    }
  }

  const db = new Database(resolvedPath);
  if (resolvedPath !== ":memory:") chmodSync(resolvedPath, 0o600);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      razorpay_order_id TEXT NOT NULL UNIQUE,
      razorpay_payment_id TEXT UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('payment_pending', 'paid')),
      amount INTEGER NOT NULL CHECK (amount > 0),
      currency TEXT NOT NULL CHECK (currency = 'INR'),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line1 TEXT NOT NULL,
      address_line2 TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      unit_price INTEGER NOT NULL CHECK (unit_price > 0),
      quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
      PRIMARY KEY (order_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS order_notifications (
      order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
      attempted_at TEXT,
      sent_at TEXT,
      last_error TEXT
    );
  `);
  db.prepare(`
    DELETE FROM orders
    WHERE status = 'payment_pending'
      AND julianday(created_at) < julianday('now', '-24 hours')
  `).run();
  return db;
}

export function insertPendingOrder(db, order) {
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      id, razorpay_order_id, status, amount, currency, full_name, email, phone,
      address_line1, address_line2, city, state, postal_code, created_at, updated_at
    ) VALUES (
      @id, @razorpayOrderId, 'payment_pending', @amount, 'INR', @fullName, @email, @phone,
      @addressLine1, @addressLine2, @city, @state, @postalCode, @createdAt, @createdAt
    )
  `);
  const insertItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity)
    VALUES (@orderId, @productId, @productName, @unitPrice, @quantity)
  `);
  const persist = db.transaction((data) => {
    insertOrder.run(data);
    for (const item of data.items) {
      insertItem.run({ ...item, orderId: data.id });
    }
  });
  persist(order);
}

export function findOrderByRazorpayId(db, razorpayOrderId) {
  return db.prepare("SELECT * FROM orders WHERE razorpay_order_id = ?").get(razorpayOrderId);
}

export function findOrderById(db, id) {
  return db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
}

export function markOrderPaid(db, { id, paymentId, updatedAt }) {
  const markPaid = db.prepare(`
    UPDATE orders
    SET status = 'paid', razorpay_payment_id = ?, updated_at = ?
    WHERE id = ? AND status = 'payment_pending'
  `);
  const enqueueNotification = db.prepare(`
    INSERT OR IGNORE INTO order_notifications (order_id, status)
    VALUES (?, 'pending')
  `);
  const update = db.transaction(() => {
    const result = markPaid.run(paymentId, updatedAt, id).changes;
    if (result) enqueueNotification.run(id);
    return result;
  });
  return update();
}

export function getOrderItems(db, orderId) {
  return db.prepare(`
    SELECT product_id AS id, product_name AS name, unit_price AS price, quantity
    FROM order_items WHERE order_id = ? ORDER BY product_name
  `).all(orderId);
}

export function claimOrderNotification(db, orderId, attemptedAt) {
  return db.prepare(`
    UPDATE order_notifications
    SET status = 'sending', attempted_at = ?, last_error = NULL
    WHERE order_id = ?
      AND (
        status IN ('pending', 'failed')
        OR (status = 'sending' AND julianday(attempted_at) < julianday('now', '-5 minutes'))
      )
  `).run(attemptedAt, orderId).changes;
}

export function markOrderNotificationSent(db, orderId, sentAt) {
  return db.prepare(`
    UPDATE order_notifications
    SET status = 'sent', sent_at = ?, last_error = NULL
    WHERE order_id = ?
  `).run(sentAt, orderId).changes;
}

export function markOrderNotificationFailed(db, orderId, error) {
  return db.prepare(`
    UPDATE order_notifications
    SET status = 'failed', last_error = ?
    WHERE order_id = ?
  `).run(String(error).slice(0, 500), orderId).changes;
}
