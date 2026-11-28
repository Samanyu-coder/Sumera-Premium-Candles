import { createHmac, timingSafeEqual } from "node:crypto";
import { FREE_SHIPPING_THRESHOLD, products, STANDARD_SHIPPING_FEE } from "../catalog.js";

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requiredText(value, label, maxLength) {
  if (typeof value !== "string") {
    throw new RequestError(400, `${label} is required.`);
  }
  const text = value.trim();
  if (!text || text.length > maxLength) {
    throw new RequestError(400, `${label} is required and must be ${maxLength} characters or fewer.`);
  }
  return text;
}

export function validateAddress(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new RequestError(400, "Delivery address is required.");
  }

  const fullName = requiredText(input.fullName, "Full name", 100);
  const email = requiredText(input.email, "Email address", 254).toLowerCase();
  const phone = requiredText(input.phone, "Mobile number", 20).replace(/[\s()-]/g, "");
  const addressLine1 = requiredText(input.addressLine1, "Address line 1", 160);
  const addressLine2 = typeof input.addressLine2 === "string" ? input.addressLine2.trim().slice(0, 160) : "";
  const city = requiredText(input.city, "City", 80);
  const state = requiredText(input.state, "State", 80);
  const postalCode = requiredText(input.postalCode, "PIN code", 6);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RequestError(400, "Enter a valid email address.");
  }
  if (!/^(?:\+91)?[6-9]\d{9}$/.test(phone)) {
    throw new RequestError(400, "Enter a valid Indian mobile number.");
  }
  if (!/^[1-9]\d{5}$/.test(postalCode)) {
    throw new RequestError(400, "Enter a valid 6-digit Indian PIN code.");
  }

  return {
    fullName,
    email,
    phone,
    addressLine1,
    addressLine2,
    city,
    state,
    postalCode
  };
}

export function calculateCheckout(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > products.length) {
    throw new RequestError(400, "Your bag is empty or contains too many different products.");
  }

  const seen = new Set();
  const lineItems = items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new RequestError(400, "The bag contains an invalid product.");
    }
    const product = products.find((candidate) => candidate.id === item.id);
    if (!product || seen.has(product.id)) {
      throw new RequestError(400, "The bag contains an unknown or duplicate product.");
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10) {
      throw new RequestError(400, "Each candle quantity must be between 1 and 10.");
    }
    seen.add(product.id);
    return {
      productId: product.id,
      productName: product.name,
      unitPrice: product.price,
      quantity: item.quantity
    };
  });

  const subtotal = lineItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const total = subtotal + shipping;
  return {
    items: lineItems,
    subtotal,
    shipping,
    total,
    amountPaise: total * 100
  };
}

export function signatureMatches(payload, suppliedSignature, secret) {
  if (typeof suppliedSignature !== "string" || !/^[a-f\d]{64}$/i.test(suppliedSignature)) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(payload).digest();
  const supplied = Buffer.from(suppliedSignature, "hex");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}
