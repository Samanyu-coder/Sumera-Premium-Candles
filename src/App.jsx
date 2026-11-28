import { useEffect, useMemo, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import {
  FREE_SHIPPING_THRESHOLD,
  products,
  STANDARD_SHIPPING_FEE
} from "../catalog.js";
import "../styles.css";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

function readSavedCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("sumrea-cart") || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) =>
      products.some((product) => product.id === item.id) &&
      Number.isInteger(item.quantity) &&
      item.quantity > 0 &&
      item.quantity <= 10
    );
  } catch {
    return [];
  }
}

function Header({ count, onOpenCart }) {
  return (
    <>
      <div className="announcement">
        A little something for your space — complimentary shipping on orders over ₹1,500
      </div>
      <header className="site-header">
        <Link className="brand-lockup" to="/" aria-label="Sumrea home">
          <img className="brand-symbol" src="/sumrea-mark.svg" alt="" />
          <span className="wordmark">SUMREA</span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="/#shop">Shop candles</a>
          <a href="/#story">Our story</a>
          <a href="/#ritual">The ritual</a>
        </nav>
        <button className="cart-trigger" onClick={onOpenCart} aria-label="Open shopping bag">
          Bag <span>{count}</span>
        </button>
      </header>
    </>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <Link className="footer-logo-link" to="/" aria-label="Sumrea home">
          <img className="footer-logo" src="/sumrea-logo.png" alt="SUMREA — Where Light Becomes a Feeling" />
        </Link>
        <p>Small-batch candles for slower days.</p>
        <div className="footer-links">
          <a href="/#shop">Shop</a>
          <a href="/#story">Our story</a>
          <a href="mailto:hello@sumrea.com">Get in touch</a>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Sumrea Studio</span>
        <span>Made with intention, for your everyday.</span>
        <a href="/#top">Back to top ↑</a>
      </div>
    </footer>
  );
}

function ProductCard({ product, onAdd }) {
  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <img className="product-image" src={product.image} alt={product.alt} loading="lazy" />
        <span className="product-tag">{product.label}</span>
        <button className="quick-add" onClick={() => onAdd(product.id)} aria-label={`Add ${product.name} to bag`}>
          Add to bag <span aria-hidden="true">+</span>
        </button>
      </div>
      <div className="product-info">
        <div className="product-name-row">
          <h3 className="product-name">{product.name}</h3>
          <span className="product-price">{currency.format(product.price)}</span>
        </div>
        <p className="product-notes">{product.notes}</p>
      </div>
    </article>
  );
}

function Home({ onAdd }) {
  const [filter, setFilter] = useState("all");
  const visibleProducts = filter === "all"
    ? products
    : products.filter((product) => product.category === filter);

  function subscribe(event) {
    event.preventDefault();
    event.currentTarget.reset();
    event.currentTarget.nextElementSibling.textContent =
      "Thanks for your interest — newsletter signup is coming soon.";
  }

  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">A softer kind of everyday</p>
          <h1>Make room<br />for <em>the moment.</em></h1>
          <p className="hero-description">
            Thoughtfully made candles for the slow mornings, the long evenings, and everything in between.
          </p>
          <a className="button button-dark" href="#shop">Find your candle <span aria-hidden="true">↗</span></a>
          <div className="hero-note"><span className="tiny-sun">✳</span> Hand-poured in small batches</div>
        </div>
        <div className="hero-image" role="img" aria-label="A warm, sunlit still life with a candle">
          <div className="hero-image-caption"><span>01 / 04</span><span>THE EVERYDAY COLLECTION</span></div>
        </div>
        <span className="hero-vertical">LIGHT, THEN LET IT GO</span>
      </section>

      <section className="intro-strip" aria-label="Our values">
        <span>Made slowly, with care</span><i>✳</i>
        <span>Clean-burning coconut wax</span><i>✳</i>
        <span>Scents inspired by the natural world</span>
      </section>

      <section className="shop-section section-wrap" id="shop">
        <div className="section-heading">
          <div>
            <p className="eyebrow">A little light goes a long way</p>
            <h2>Find your <em>favourite.</em></h2>
          </div>
          <a className="text-link" href="#shop">Explore the collection <span aria-hidden="true">↗</span></a>
        </div>
        <div className="filter-row" role="group" aria-label="Filter candles">
          {["all", "floral", "woody", "fresh"].map((item) => (
            <button
              className={`filter-chip${filter === item ? " active" : ""}`}
              data-filter={item}
              key={item}
              onClick={() => setFilter(item)}
            >
              {item === "all" ? "All candles" : item[0].toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>
        <div className="product-grid">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} onAdd={onAdd} />
          ))}
        </div>
      </section>

      <section className="story-section" id="story">
        <div className="story-photo" role="img" aria-label="A candle glowing in a calm, natural home" />
        <div className="story-copy">
          <p className="eyebrow">A note from us</p>
          <h2>Not just a candle.<br /><em>A small permission slip.</em></h2>
          <p>
            To put your phone down. To open the windows. To take the long way home. Sumrea began with a simple thought: the everyday deserves a little more tenderness.
          </p>
          <a className="text-link" href="#ritual">A little more about us <span aria-hidden="true">↗</span></a>
          <span className="story-mark">s.</span>
        </div>
      </section>

      <section className="ritual-section section-wrap" id="ritual">
        <div className="ritual-top">
          <p className="eyebrow">An invitation to slow down</p>
          <h2>Make a little <em>ritual of it.</em></h2>
        </div>
        <div className="ritual-steps">
          <article><span>01</span><h3>Trim the wick</h3><p>A shorter wick means a steadier flame. Just a little snip before each light.</p></article>
          <article><span>02</span><h3>Let the wax pool</h3><p>Give your candle a little time to melt evenly all the way to the edges.</p></article>
          <article><span>03</span><h3>Stay a while</h3><p>Put the kettle on. Take a breath. This moment is yours.</p></article>
        </div>
      </section>

      <section className="newsletter">
        <p className="eyebrow">Notes for slower days</p>
        <h2>A little light in<br /><em>your inbox.</em></h2>
        <p>New scents, small rituals, and the occasional lovely thing.</p>
        <form className="newsletter-form" onSubmit={subscribe}>
          <label className="sr-only" htmlFor="newsletter-email">Your email address</label>
          <input id="newsletter-email" name="email" type="email" placeholder="Your email address" required />
          <button type="submit" aria-label="Sign up">Join us <span aria-hidden="true">↗</span></button>
        </form>
        <p className="form-message" aria-live="polite" />
      </section>
    </main>
  );
}

function CartDrawer({ cart, onClose, onChangeQuantity, subtotal, onCheckout }) {
  const quantity = cart.reduce((total, item) => total + item.quantity, 0);
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  return (
    <>
      <button className="overlay" onClick={onClose} aria-label="Close shopping bag" />
      <aside className="cart-drawer is-open" aria-label="Your shopping bag">
        <div className="drawer-header">
          <div><p className="eyebrow">Your little ritual</p><h2>Your bag <span>({quantity})</span></h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close shopping bag">×</button>
        </div>
        {cart.length > 0 ? (
          <>
            <div className="cart-items">
              {cart.map(({ product, quantity: count }) => (
                <article className="cart-line" key={product.id}>
                  <img src={product.image} alt="" />
                  <div className="cart-line-copy">
                    <h3>{product.name}</h3>
                    <p>{product.notes}</p>
                    <div className="quantity-control" aria-label={`Quantity for ${product.name}`}>
                      <button onClick={() => onChangeQuantity(product.id, -1)} aria-label={`Remove one ${product.name}`}>−</button>
                      <span>{count}</span>
                      <button onClick={() => onChangeQuantity(product.id, 1)} aria-label={`Add one ${product.name}`}>+</button>
                    </div>
                  </div>
                  <span className="cart-line-price">{currency.format(product.price * count)}</span>
                </article>
              ))}
            </div>
            <div className="drawer-footer">
              <div className="shipping-note">
                {remaining
                  ? `You're ${currency.format(remaining)} away from complimentary shipping.`
                  : "Your order ships on us. Lovely choice."}
              </div>
              <div className="subtotal"><span>Subtotal</span><strong>{currency.format(subtotal)}</strong></div>
              <p className="tax-note">Delivery is ₹99 below ₹1,500; free above.</p>
              <button className="button button-dark checkout-button" onClick={onCheckout}>
                Continue to checkout <span aria-hidden="true">↗</span>
              </button>
            </div>
          </>
        ) : (
          <div className="cart-empty">
            <span>✳</span><p>Your bag is taking a little breather.</p>
            <a className="text-link" href="/#shop" onClick={onClose}>Find a candle ↗</a>
          </div>
        )}
      </aside>
    </>
  );
}

function Checkout({ cart, subtotal, gateway, clearCart }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mockOrderId, setMockOrderId] = useState("");
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const total = subtotal + shipping;
  const cartItems = cart.map(({ product, quantity }) => ({ id: product.id, quantity }));

  async function submitOrder(event) {
    event.preventDefault();
    setError("");
    setBusy(true);

    try {
      if (!gateway.enabled) {
        throw new Error("Online payment is not configured yet. Add your Razorpay keys to the server environment first.");
      }

      const formData = new FormData(event.currentTarget);
      const address = Object.fromEntries(formData.entries());
      const orderResponse = await fetch("/api/payment/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cartItems, address })
      });
      const orderData = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(orderData.error || "We couldn't create your order.");

      if (orderData.mode === "mock") {
        setMockOrderId(orderData.orderId);
        setBusy(false);
        return;
      }

      const loaded = await loadRazorpay();
      if (!loaded || !window.Razorpay) {
        throw new Error("The secure payment window could not be loaded. Please try again.");
      }

      const paymentWindow = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "Sumrea",
        description: "Small-batch candles",
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: address.fullName,
          email: address.email,
          contact: address.phone
        },
        theme: { color: "#666b4e" },
        modal: {
          ondismiss: () => setBusy(false)
        },
        handler: async (payment) => {
          try {
            const verificationResponse = await fetch("/api/payment/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payment)
            });
            const verification = await verificationResponse.json();
            if (!verificationResponse.ok) {
              throw new Error(verification.error || "Payment could not be verified.");
            }
            clearCart();
            navigate(`/order-confirmation/${verification.orderId}`);
          } catch (verificationError) {
            setError(verificationError.message);
            setBusy(false);
          }
        }
      });

      paymentWindow.on("payment.failed", (payment) => {
        setError(payment.error?.description || "Payment was not completed. Your bag is still saved.");
        setBusy(false);
      });
      paymentWindow.open();
      setBusy(false);
    } catch (submitError) {
      setError(submitError.message);
      setBusy(false);
    }
  }

  async function completeMockPayment() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/payment/mock/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: mockOrderId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The test payment could not be completed.");
      clearCart();
      navigate(`/order-confirmation/${result.orderId}`);
    } catch (paymentError) {
      setError(paymentError.message);
      setBusy(false);
    }
  }

  if (cart.length === 0) {
    return (
      <main className="checkout-page">
        <section className="checkout-empty">
          <p className="eyebrow">Your bag is empty</p>
          <h1>Find a little <em>light.</em></h1>
          <Link className="button button-dark" to="/#shop">Explore candles <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
    );
  }

  return (
    <main className="checkout-page section-wrap">
      <Link className="back-link" to="/#shop">← Back to the collection</Link>
      <div className="checkout-title">
        <p className="eyebrow">A few details, then your candle is on its way</p>
        <h1>Delivery &amp; <em>payment.</em></h1>
      </div>
      <div className="checkout-layout">
        <section className="checkout-form-panel">
          <h2>Where should we send it?</h2>
          <p className="checkout-section-intro">We deliver across India. Please add a complete address for your parcel.</p>
          <form id="delivery-form" className="address-form" onSubmit={submitOrder}>
            <div className="form-grid">
              <label className="form-field full-span">
                <span>Full name</span>
                <input name="fullName" autoComplete="name" minLength="2" maxLength="100" required />
              </label>
              <label className="form-field">
                <span>Email address</span>
                <input name="email" type="email" autoComplete="email" maxLength="254" required />
              </label>
              <label className="form-field">
                <span>Mobile number</span>
                <input name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="10-digit number" pattern="(?:\+91(?: |-)?|)[6-9][0-9]{9}" title="Enter a valid Indian mobile number" required />
              </label>
              <label className="form-field full-span">
                <span>Address line 1</span>
                <input name="addressLine1" autoComplete="address-line1" maxLength="160" placeholder="House / flat, street, area" required />
              </label>
              <label className="form-field full-span">
                <span>Address line 2 <small>Optional</small></span>
                <input name="addressLine2" autoComplete="address-line2" maxLength="160" placeholder="Apartment, landmark, etc." />
              </label>
              <label className="form-field">
                <span>City</span>
                <input name="city" autoComplete="address-level2" maxLength="80" required />
              </label>
              <label className="form-field">
                <span>State</span>
                <input name="state" autoComplete="address-level1" maxLength="80" required />
              </label>
              <label className="form-field">
                <span>PIN code</span>
                <input name="postalCode" autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength="6" required />
              </label>
              <label className="form-field">
                <span>Country</span>
                <input value="India" readOnly aria-readonly="true" />
              </label>
            </div>
            <div className="payment-section">
              <h2>Payment</h2>
              <p>Pay securely with UPI, cards, net banking, or supported wallets via Razorpay.</p>
              {gateway.mode === "mock" && (
                <div className="payment-notice mock-notice" role="status">
                  Local test mode — no money will be charged.
                </div>
              )}
              {!gateway.enabled && (
                <div className="payment-notice" role="status">
                  {gateway.error || "Razorpay is not configured yet. Add the test or live keys on the server to enable checkout."}
                </div>
              )}
              {error && <div className="form-error" role="alert">{error}</div>}
              {mockOrderId ? (
                <div className="mock-payment">
                  <p>Your test order is ready. Complete this simulation to see the order confirmation.</p>
                  <button className="button button-dark pay-button" type="button" onClick={completeMockPayment} disabled={busy}>
                    {busy ? "Completing test…" : "Simulate successful payment"}
                    <span aria-hidden="true">↗</span>
                  </button>
                </div>
              ) : (
                <button className="button button-dark pay-button" type="submit" disabled={busy || gateway.loading || !gateway.enabled}>
                  {busy ? "Preparing secure checkout…" : gateway.mode === "mock" ? "Create test order" : `Pay ${currency.format(total)}`}
                  <span aria-hidden="true">↗</span>
                </button>
              )}
              <p className="payment-footnote">Your card or UPI details are handled by Razorpay and are never stored by Sumrea.</p>
            </div>
          </form>
        </section>

        <aside className="checkout-order-panel">
          <h2>Your order</h2>
          <div className="checkout-products">
            {cart.map(({ product, quantity }) => (
              <div className="checkout-product" key={product.id}>
                <img src={product.image} alt="" />
                <div><strong>{product.name}</strong><span>Qty {quantity}</span></div>
                <span>{currency.format(product.price * quantity)}</span>
              </div>
            ))}
          </div>
          <div className="order-totals">
            <div><span>Subtotal</span><span>{currency.format(subtotal)}</span></div>
            <div><span>Delivery</span><span>{shipping ? currency.format(shipping) : "Complimentary"}</span></div>
            <div className="order-grand-total"><strong>Total</strong><strong>{currency.format(total)}</strong></div>
          </div>
          <p className="checkout-secure">✳ Secure checkout · Carefully packed · Delivered with care</p>
        </aside>
      </div>
    </main>
  );
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function OrderConfirmation() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/orders/${encodeURIComponent(orderId)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Order details are unavailable.");
        if (active) setOrder(data);
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message);
      });
    return () => { active = false; };
  }, [orderId]);

  return (
    <main className="confirmation-page">
      <section className="confirmation-card">
        <span className="confirmation-mark">✳</span>
        <p className="eyebrow">A little light is on its way</p>
        <h1>Thank <em>you.</em></h1>
        {error ? <p className="form-error" role="alert">{error}</p> : order ? (
          <>
            <p>Your order <strong>{order.id}</strong> is {order.status === "paid" ? "confirmed" : "being confirmed"}.</p>
            <div className="confirmation-total"><span>Order total</span><strong>{currency.format(order.amount / 100)}</strong></div>
            <p className="checkout-fine">We’ll use the delivery details you provided to get your candles to you.</p>
          </>
        ) : <p>Checking your order…</p>}
        <Link className="button button-dark" to="/">Back to Sumrea <span aria-hidden="true">↗</span></Link>
      </section>
    </main>
  );
}

function App() {
  const [cart, setCart] = useState(readSavedCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [gateway, setGateway] = useState({ loading: true, enabled: false });
  const navigate = useNavigate();
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  const items = useMemo(() => cart.map((item) => ({
    ...item,
    product: products.find((product) => product.id === item.id)
  })), [cart]);
  const subtotal = items.reduce((total, item) => total + item.product.price * item.quantity, 0);

  useEffect(() => {
    localStorage.setItem("sumrea-cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    let active = true;
    fetch("/api/payment/config")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Checkout service is unavailable.");
        if (active) setGateway({ loading: false, ...data });
      })
      .catch((error) => {
        if (active) setGateway({ loading: false, enabled: false, error: error.message });
      });
    return () => { active = false; };
  }, []);

  function addToCart(id) {
    setCart((current) => {
      const existing = current.find((item) => item.id === id);
      if (existing) {
        return current.map((item) => item.id === id
          ? { ...item, quantity: Math.min(item.quantity + 1, 10) }
          : item);
      }
      return [...current, { id, quantity: 1 }];
    });
    setCartOpen(true);
  }

  function changeQuantity(id, amount) {
    setCart((current) => current
      .map((item) => item.id === id
        ? { ...item, quantity: item.quantity + amount }
        : item)
      .filter((item) => item.quantity > 0)
      .map((item) => ({ ...item, quantity: Math.min(item.quantity, 10) })));
  }

  function beginCheckout() {
    setCartOpen(false);
    navigate("/checkout");
  }

  function clearCart() {
    setCart([]);
  }

  return (
    <>
      <Header count={count} onOpenCart={() => setCartOpen(true)} />
      <Routes>
        <Route path="/" element={<Home onAdd={addToCart} />} />
        <Route path="/checkout" element={
          <Checkout cart={items} subtotal={subtotal} gateway={gateway} clearCart={clearCart} />
        } />
        <Route path="/order-confirmation/:orderId" element={<OrderConfirmation />} />
        <Route path="*" element={<main className="checkout-empty"><h1>That page wandered off.</h1><Link to="/">Back home</Link></main>} />
      </Routes>
      <Footer />
      {cartOpen && (
        <CartDrawer
          cart={items}
          subtotal={subtotal}
          onClose={() => setCartOpen(false)}
          onChangeQuantity={changeQuantity}
          onCheckout={beginCheckout}
        />
      )}
    </>
  );
}

export default App;
