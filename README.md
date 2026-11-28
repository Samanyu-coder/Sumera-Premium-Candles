# Sumrea

React storefront with an Express API, SQLite order storage, and a Razorpay checkout integration for India (INR).

## Run locally

1. Install Node.js 20.19+ and copy `.env.example` to `.env`.
2. Leave `PAYMENT_MODE=mock` for a local no-charge checkout simulation, or set `PAYMENT_MODE=razorpay` and add your Razorpay **test-mode** key ID and secret to `.env`. Keep secrets on the server; never add them to frontend code or commit `.env`.
3. Configure your SMTP values in `.env` if you want owner notification emails delivered. Replace the placeholder addresses in `ORDER_NOTIFICATION_EMAIL`, `SMTP_USER`, and `SMTP_FROM`.
4. Run `npm install`, then `npm run dev`.
5. Open the Vite URL printed in the terminal (normally `http://127.0.0.1:5173`).

Mock mode is enabled only by the development server and never contacts a payment provider or charges money; it exercises order/address saving, paid status, and notification handling. Use Razorpay test credentials and test payment methods to test the real checkout integration before configuring live credentials.

## Checkout and orders

The browser sends product IDs, quantities, and the delivery address to the Express API. The server validates the Indian delivery address, looks up prices from `catalog.js`, adds ₹99 delivery below ₹1,500 (free at ₹1,500 and above), creates a Razorpay order, and saves the pending order and address in SQLite. Payment signatures are checked server-side and the payment is confirmed with Razorpay before the order is marked paid. Unpaid checkout records older than 24 hours are cleaned up when the API starts.

On successful payment (or simulated success in development mock mode), Sumrea emails the order and delivery details to `ORDER_NOTIFICATION_EMAIL`. Configure the SMTP host, port, user, sender, recipient, and password in your local `.env`. For Gmail, turn on Google 2-Step Verification, create an App Password at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords), and put that app password in `.env` as `SMTP_PASS`. Do not use your normal Gmail password or commit SMTP credentials. Google may not offer App Passwords for some managed or protected accounts. If SMTP is not configured, orders still complete and the API logs that the notification was not sent.

To test email delivery without charging anyone, leave `PAYMENT_MODE=mock`, add the App Password, run `npm run dev`, and complete a test order. The owner notification is sent only after the mock order is marked paid.

To receive payment updates if a customer closes the payment window, configure a Razorpay webhook at `/api/payment/webhook` for the `payment.captured` event and set the matching webhook secret in `RAZORPAY_WEBHOOK_SECRET`.

The API persists delivery names, contact details, and addresses in `data/sumrea.sqlite`. Protect this database and its backups as personal data. For deployment, use HTTPS, set environment secrets through the hosting platform, and use durable private storage for the database (or migrate it to a managed database). Verify shipping coverage, product details, delivery pricing, privacy terms, and support contact before taking live orders.

## Commands

- `npm run dev` — Vite frontend and local API with reload
- `npm run build` — production frontend build
- `npm start` — production Express server (serves `dist` when built)
- `npm test` — checkout validation and API tests
