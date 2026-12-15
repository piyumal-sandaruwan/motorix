import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  LoaderCircle,
  LockKeyhole,
  PackageCheck,
} from 'lucide-react';
import { ApiError, errorMessage } from '../../api/client';
import { money } from '../../data/catalog';
import { useAuth } from '../auth/store';
import { useCart } from '../cart/store';
import { useResource, useSavedProducts } from '../catalog/catalogService';
import { orderDate } from '../customer/orders';
import {
  checkoutPayload,
  getOrder,
  getQuote,
  placeOrder,
  type DeliveryAddress,
  type Quote,
} from './checkoutService';
import './checkout.css';

function Totals({ quote }: { quote: Quote }) {
  return (
    <dl className="checkout-totals">
      <div>
        <dt>Subtotal</dt>
        <dd>{money(quote.subtotal_lkr)}</dd>
      </div>
      <div>
        <dt>Delivery</dt>
        <dd>{money(quote.shipping_lkr)}</dd>
      </div>
      <div>
        <dt>Total</dt>
        <dd>{money(quote.total_lkr)}</dd>
      </div>
    </dl>
  );
}

export function Checkout() {
  const user = useAuth((s) => s.user);
  return <CheckoutForm key={user?.id} />;
}

function CheckoutForm() {
  const user = useAuth((s) => s.user)!;
  const quantities = useCart((s) => s.quantities);
  const products = useSavedProducts(Object.keys(quantities));
  const items = (products.data ?? [])
    .map((p) => ({ product_id: p.id, quantity: quantities[p.sku] }))
    .sort((a, b) => a.product_id.localeCompare(b.product_id));
  const key = JSON.stringify(items);
  const available =
    !!products.data &&
    products.data.length === Object.keys(quantities).length &&
    products.data.every(
      (p) => p.stock >= quantities[p.sku] && quantities[p.sku] <= 20,
    );
  const loadQuote = useCallback(
    async () => ({
      ...(await getQuote(JSON.parse(key))),
      selection: key,
    }),
    [key],
  );
  const quote = useResource(items.length ? loadQuote : null);
  const reviewed = quote.data?.selection === key;
  const navigate = useNavigate();
  const attempt = useRef<Awaited<ReturnType<typeof checkoutPayload>> | null>(
    null,
  );
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const [address, setAddress] = useState<DeliveryAddress>({
    recipient_name: user.full_name,
    phone: '',
    address_line1: '',
    address_line2: '',
    city: '',
    postal_code: '',
  });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || !quote.data || !available || !reviewed) return;
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      attempt.current ??= await checkoutPayload(
        user.id,
        items,
        address,
        quote.data.total_lkr,
      );
      const order = await placeOrder(attempt.current.payload);
      if (useAuth.getState().user?.id !== user.id) return;
      sessionStorage.removeItem(attempt.current.storageKey);
      useCart
        .getState()
        .completeCheckout(
          Object.fromEntries(
            order.items.map((item) => [item.sku, item.quantity]),
          ),
        );
      navigate('/checkout/confirmation/' + order.id, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
      if (e instanceof ApiError && [400, 409, 422].includes(e.status)) {
        attempt.current = null;
        setUncertain(false);
        quote.reload();
      } else {
        setUncertain(true);
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }
  if (!Object.keys(quantities).length)
    return (
      <main className="checkout-page">
        <h1>Your cart is empty</h1>
        <p>Add parts to your cart to begin checkout.</p>
        <Link className="button primary" to="/#catalog">
          Browse parts
        </Link>
      </main>
    );
  return (
    <main className="checkout-page">
      <Link to="/#catalog" className="text-button">
        ← Continue shopping
      </Link>
      <div className="eyebrow">MOTORIX / CHECKOUT</div>
      <h1>Ready for the road.</h1>
      <p className="muted">
        Review your parts and delivery details to place your order.
      </p>
      <form className="checkout-grid" onSubmit={(e) => void submit(e)}>
        <section className="checkout-card">
          <h2>Delivery details</h2>
          <fieldset disabled={pending || uncertain}>
            {(
              [
                ['recipient_name', 'Full name', 'name', 2, 100],
                ['phone', 'Phone number', 'tel', 7, 25],
                ['address_line1', 'Address', 'address-line1', 3, 200],
                [
                  'address_line2',
                  'Address line 2 (optional)',
                  'address-line2',
                  0,
                  200,
                ],
                ['city', 'City', 'address-level2', 2, 100],
                ['postal_code', 'Postal code (optional)', 'postal-code', 0, 20],
              ] as const
            ).map(([name, label, autocomplete, min, max]) => (
              <label key={name} htmlFor={name}>
                {label}
                <input
                  id={name}
                  name={name}
                  autoComplete={autocomplete}
                  type={name === 'phone' ? 'tel' : 'text'}
                  required={min > 0}
                  minLength={min}
                  maxLength={max}
                  value={address[name]}
                  onChange={(e) =>
                    setAddress((a) => ({ ...a, [name]: e.target.value }))
                  }
                  onBlur={() =>
                    setAddress((a) => ({ ...a, [name]: a[name].trim() }))
                  }
                />
              </label>
            ))}
          </fieldset>
          <div className="checkout-note">
            <LockKeyhole size={20} />
            <p>
              No payment is collected at checkout. Your order will be placed
              with pending status.
            </p>
          </div>
        </section>
        <section className="checkout-card">
          <h2>Order summary</h2>
          {(products.loading || quote.loading) && (
            <p role="status">Checking current prices and stock…</p>
          )}
          {(products.error || quote.error) && (
            <p role="alert">
              {products.error || quote.error}
              <button
                type="button"
                className="text-button"
                disabled={pending || uncertain}
                onClick={() => {
                  products.reload();
                  quote.reload();
                }}
              >
                Try again
              </button>
            </p>
          )}
          {!products.loading && !products.error && !available && (
            <p role="alert">
              Some items are unavailable or exceed the limit of 20 per product.
              Update your cart using the cart icon.
            </p>
          )}
          {quote.data && (
            <>
              {quote.data.items.map((item) => (
                <div className="checkout-line" key={item.product_id}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      {item.sku} · {item.quantity} ×{' '}
                      {money(item.unit_price_lkr)}
                    </small>
                  </div>
                  <b>{money(item.line_total_lkr)}</b>
                </div>
              ))}
              <Totals quote={quote.data} />
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {uncertain && (
            <p>
              Retry to check this same order safely, or{' '}
              <Link to="/account">check My orders</Link> before starting again.
            </p>
          )}
          <button
            className="button primary checkout-submit"
            disabled={
              pending ||
              !available ||
              products.loading ||
              quote.loading ||
              !reviewed ||
              !quote.data ||
              !!quote.error
            }
          >
            {pending ? (
              <>
                <LoaderCircle className="auth-spin" size={18} />
                Placing order…
              </>
            ) : uncertain ? (
              'Retry order confirmation'
            ) : (
              <>
                <PackageCheck size={18} />
                Place order
              </>
            )}
          </button>
        </section>
      </form>
    </main>
  );
}

export function OrderConfirmation() {
  const { id = '' } = useParams();
  const order = useResource(useCallback(() => getOrder(id), [id]));
  return (
    <main className="checkout-page checkout-confirmation">
      {order.loading ? (
        <p role="status">Loading your order…</p>
      ) : order.error ? (
        <p role="alert">
          {order.error}{' '}
          <button className="text-button" onClick={order.reload}>
            Retry
          </button>
        </p>
      ) : (
        order.data && (
          <section className="checkout-card">
            <CheckCircle2 size={48} />
            <div className="eyebrow">Order received</div>
            <h1>Thank you for your order.</h1>
            <p>
              <strong>{order.data.order_number}</strong> ·{' '}
              {orderDate(order.data.created_at)}
            </p>
            <p>Status · {order.data.status}</p>
            <p>No payment has been collected.</p>
            {order.data.items.map((item) => (
              <div className="checkout-line" key={item.product_id}>
                <span>
                  {item.quantity} × {item.name}
                </span>
                <b>{money(item.line_total_lkr)}</b>
              </div>
            ))}
            <Totals quote={order.data} />
            <p>
              Deliver to {order.data.shipping_address.recipient_name},{' '}
              {order.data.shipping_address.address_line1},{' '}
              {order.data.shipping_address.city}.
            </p>
            <div className="checkout-actions">
              <Link className="button primary" to="/account#my-orders">
                Track my order
              </Link>
              <Link className="button" to="/#catalog">
                Continue shopping
              </Link>
            </div>
          </section>
        )
      )}
    </main>
  );
}
