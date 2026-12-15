import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  LoaderCircle,
  Package,
  RefreshCw,
  Search,
} from 'lucide-react';
import { errorMessage } from '../../api/client';
import { money } from '../../data/catalog';
import { orderDate, type Order } from '../customer/orders';
import {
  getAdminOrders,
  nextOrderStatus,
  orderPageSize,
  orderStatuses,
  updateOrderStatus,
} from './orderService';
import './orders.css';

function Status({ value }: { value: string }) {
  return (
    <span className="mx-order-status" data-status={value}>
      {value}
    </span>
  );
}

function OrderDetails({
  order,
  changed,
}: {
  order: Order;
  changed: (updated?: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const next = nextOrderStatus(order.status);
  const address = order.shipping_address;
  async function advance() {
    if (!next || locked.current) return;
    locked.current = true;
    setPending(true);
    setError('');
    try {
      await updateOrderStatus(order.id, next);
      changed(true);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      locked.current = false;
      setPending(false);
    }
  }
  return (
    <details className="mx-order">
      <summary>
        <Package size={22} aria-hidden="true" />
        <div>
          <strong>{order.order_number}</strong>
          <small>
            {orderDate(order.created_at)} · {address.recipient_name}
          </small>
        </div>
        <Status value={order.status} />
        <strong>{money(order.total_lkr)}</strong>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="mx-order-details">
        <ol className="mx-order-progress" aria-label="Order progress">
          {orderStatuses.map((status, index) => (
            <li
              key={status}
              className={
                index <=
                orderStatuses.findIndex((stage) => stage === order.status)
                  ? 'reached'
                  : ''
              }
              aria-current={status === order.status ? 'step' : undefined}
            >
              {status}
            </li>
          ))}
        </ol>
        <div className="mx-order-columns">
          <div>
            <h3>Ordered items</h3>
            {order.items.map((item) => (
              <div className="mx-order-line" key={item.product_id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {item.sku} · {item.quantity} × {money(item.unit_price_lkr)}
                  </small>
                </div>
                <b>{money(item.line_total_lkr)}</b>
              </div>
            ))}
            <dl className="mx-order-totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{money(order.subtotal_lkr)}</dd>
              </div>
              <div>
                <dt>Delivery</dt>
                <dd>{money(order.shipping_lkr)}</dd>
              </div>
              <div>
                <dt>Order total</dt>
                <dd>{money(order.total_lkr)}</dd>
              </div>
            </dl>
          </div>
          <div>
            <h3>Delivery details</h3>
            <address>
              {address.recipient_name}
              <br />
              {address.address_line1}
              {address.address_line2 && (
                <>
                  <br />
                  {address.address_line2}
                </>
              )}
              <br />
              {address.city}
              {address.postal_code && ', ' + address.postal_code}
            </address>
            {address.phone && (
              <p>
                <a href={'tel:' + address.phone}>{address.phone}</a>
              </p>
            )}
            <p className="muted mx-payment-note">
              Payment collection is not connected.
            </p>
          </div>
        </div>
        <div className="mx-order-action">
          {next ? (
            <button
              className="button primary"
              disabled={pending}
              onClick={() => void advance()}
            >
              {pending && <LoaderCircle size={16} className="auth-spin" />}
              {pending ? 'Updating…' : 'Mark as ' + next}
            </button>
          ) : (
            <p className="muted">
              {order.status === 'delivered'
                ? 'Order delivered. No further status updates.'
                : 'No status action available.'}
            </p>
          )}
          {error && (
            <p role="alert">
              {error}{' '}
              <button className="text-button" onClick={() => changed()}>
                Refresh orders
              </button>
            </p>
          )}
        </div>
      </div>
    </details>
  );
}

export function Orders({ initialStatus = '' }: { initialStatus?: string }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    const timer = setTimeout(
      () => {
        getAdminOrders(page, query, status)
          .then((result) => {
            if (active) setOrders(result);
          })
          .catch((error) => {
            if (active) setError(errorMessage(error));
          })
          .finally(() => {
            if (active) setBusy(false);
          });
      },
      query ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, query, status, version]);
  function refresh(updated = false) {
    setNotice(updated ? 'Order status updated.' : '');
    setVersion((v) => v + 1);
  }
  return (
    <section className="mx-orders" aria-label="Customer orders">
      <div className="mx-bar">
        <h2>Customer orders</h2>
        <label className="mx-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search customer orders"
            placeholder="Order, customer, phone or part"
            maxLength={100}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              setNotice('');
            }}
          />
        </label>
        <select
          aria-label="Filter orders by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
            setNotice('');
          }}
        >
          <option value="">All statuses</option>
          {orderStatuses.map((value) => (
            <option key={value} value={value}>
              {value[0].toUpperCase() + value.slice(1)}
            </option>
          ))}
        </select>
        <button
          className="icon-btn"
          aria-label="Refresh orders"
          disabled={busy}
          onClick={() => refresh()}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {busy ? (
        <p role="status">Loading customer orders…</p>
      ) : error ? (
        <p role="alert">
          {error}{' '}
          <button className="text-button" onClick={() => refresh()}>
            Retry
          </button>
        </p>
      ) : (
        <>
          {!orders.length && (
            <p>
              {query || status
                ? 'No orders match these filters.'
                : page > 1
                  ? 'No more orders on this page.'
                  : 'No customer orders yet.'}
            </p>
          )}
          {orders.map((order) => (
            <OrderDetails key={order.id} order={order} changed={refresh} />
          ))}
          {(page > 1 || orders.length === orderPageSize) && (
            <div className="mx-end">
              <button
                className="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="button"
                disabled={orders.length < orderPageSize}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
