import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Package,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import { errorMessage } from '../../api/client';
import { money } from '../../data/catalog';
import { useAuth } from '../auth/store';
import { getMyOrders, orderDate, stages, type Order } from './orders';
import './customer.css';

function OrderCard({ order }: { order: Order }) {
  const step = stages.indexOf(order.status);
  const address = order.shipping_address;
  const quantity = order.items.reduce((n, item) => n + item.quantity, 0);
  return (
    <details className="order-card">
      <summary>
        <Package className="order-icon" aria-hidden="true" />
        <div>
          <strong>{order.order_number}</strong>
          <small>
            {orderDate(order.created_at)} · {quantity}{' '}
            {quantity === 1 ? 'item' : 'items'}
          </small>
        </div>
        <span className="order-status" data-status={order.status}>
          {order.status}
        </span>
        <strong>{money(order.total_lkr)}</strong>
        <ChevronDown size={18} className="order-chevron" aria-hidden="true" />
      </summary>
      <div className="order-info">
        {step >= 0 && (
          <ol aria-label="Order progress">
            {stages.map((stage, index) => (
              <li
                key={stage}
                aria-current={index === step ? 'step' : undefined}
                className={index <= step ? 'reached' : ''}
              >
                {stage}
              </li>
            ))}
          </ol>
        )}
        {order.items.map((item) => (
          <div className="order-line" key={item.product_id}>
            <div>
              {item.name}
              <small>
                {item.sku} · {item.quantity} × {money(item.unit_price_lkr)}
              </small>
            </div>
            <strong>{money(item.line_total_lkr)}</strong>
          </div>
        ))}
        <div className="order-bottom">
          <div>
            <small>Ship to</small>
            {address.recipient_name}
            <br />
            {[
              address.address_line1,
              address.address_line2,
              address.city,
              address.postal_code,
            ]
              .filter(Boolean)
              .join(', ')}
          </div>
          <div>
            <div className="order-line">
              Subtotal<span>{money(order.subtotal_lkr)}</span>
            </div>
            <div className="order-line">
              Shipping<span>{money(order.shipping_lkr)}</span>
            </div>
            <div className="order-line">
              <strong>Total</strong>
              <strong>{money(order.total_lkr)}</strong>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}

export function CustomerDashboard() {
  const user = useAuth((s) => s.user);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState('all');
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    getMyOrders()
      .then((data) => {
        if (current) setOrders(data);
      })
      .catch((e) => {
        if (current) setError(errorMessage(e));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [refresh, user?.id]);
  const visible =
    filter === 'all'
      ? orders
      : orders.filter((order) => order.status === filter);
  return (
    <main className="customer-dashboard">
      <div className="customer-wrap">
        <div className="customer-heading">
          <div>
            <div className="eyebrow">Customer dashboard</div>
            <h1>
              Welcome, <em>{user?.full_name}</em>
            </h1>
            <p>{user?.email}</p>
          </div>
          <Link className="button primary" to="/#catalog">
            Shop parts <ArrowRight size={17} />
          </Link>
        </div>
        <section aria-labelledby="my-orders">
          <div className="order-tools">
            <h2 id="my-orders">My orders</h2>
            {orders.length > 0 && (
              <select
                aria-label="Filter by order status"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                {stages.map((stage) => (
                  <option key={stage} value={stage}>
                    {stage[0].toUpperCase() + stage.slice(1)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="icon-btn"
              disabled={loading}
              aria-label="Refresh orders"
              title="Refresh orders"
              onClick={() => setRefresh((n) => n + 1)}
            >
              <RefreshCw size={18} className={loading ? 'auth-spin' : ''} />
            </button>
          </div>
          {loading && <p role="status">Loading orders…</p>}
          {error && (
            <div role="alert">
              {error}{' '}
              <button
                className="text-button"
                onClick={() => setRefresh((n) => n + 1)}
              >
                Try again
              </button>
            </div>
          )}
          {!loading && !error && !orders.length && (
            <div className="orders-empty">
              <ShoppingBag size={38} />
              <h3>No orders yet</h3>
              <p>
                Your orders and delivery status will appear here after checkout.
              </p>
            </div>
          )}
          {orders.length === 50 && <p>Showing your 50 most recent orders.</p>}
          {!loading && !error && !!orders.length && !visible.length && (
            <p>No orders with this status.</p>
          )}
          {visible.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </section>
      </div>
    </main>
  );
}
