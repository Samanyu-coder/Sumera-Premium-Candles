import nodemailer from "nodemailer";
import {
  claimOrderNotification,
  findOrderById,
  getOrderItems,
  markOrderNotificationFailed,
  markOrderNotificationSent
} from "./database.js";

function isSmtpConfigured(env) {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.ORDER_NOTIFICATION_EMAIL);
}

export function createOrderNotifier({ db, env = process.env, transporter }) {
  const mailer = transporter || (isSmtpConfigured(env)
    ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || 587),
      secure: Number(env.SMTP_PORT || 587) === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }
    })
    : null);

  return async function notifyOwner(orderId) {
    const order = findOrderById(db, orderId);
    if (!order || order.status !== "paid") {
      throw new Error("Cannot notify the owner about an order that is not paid.");
    }

    const claimed = claimOrderNotification(db, orderId, new Date().toISOString());
    if (!claimed) return false;

    try {
      if (!mailer || !env.ORDER_NOTIFICATION_EMAIL) {
        throw new Error("SMTP is not configured; order notification could not be sent.");
      }

      const items = getOrderItems(db, orderId);
      const lines = [
        `New Sumrea order: ${order.id}`,
        `Payment ID: ${order.razorpay_payment_id}`,
        `Status: ${order.status}`,
        `Total: ₹${(order.amount / 100).toLocaleString("en-IN")}`,
        "",
        "Items:",
        ...items.map((item) =>
          `- ${item.name} × ${item.quantity} — ₹${(item.price * item.quantity).toLocaleString("en-IN")}`
        ),
        "",
        "Delivery details:",
        order.full_name,
        order.address_line1,
        order.address_line2,
        `${order.city}, ${order.state} ${order.postal_code}`,
        "India",
        `Phone: ${order.phone}`,
        `Email: ${order.email}`
      ].filter((line) => line !== "");

      await mailer.sendMail({
        from: env.SMTP_FROM || env.SMTP_USER,
        to: env.ORDER_NOTIFICATION_EMAIL,
        subject: `New Sumrea order ${order.id}`,
        text: lines.join("\n")
      });
      markOrderNotificationSent(db, orderId, new Date().toISOString());
      return true;
    } catch (error) {
      markOrderNotificationFailed(db, orderId, error.message);
      throw error;
    }
  };
}
