import { useCallback } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Clock3,
  Package,
  RefreshCw,
} from 'lucide-react';
import { useState } from 'react';
import { useResource } from '../catalog/catalogService';
import { CatalogImage } from '../catalog/CatalogImage';
import { getOverview } from './overviewService';
import './overview.css';

export function Overview({
  onOrders,
  onProducts,
}: {
  onOrders: (status?: string) => void;
  onProducts: (sku?: string) => void;
}) {
  const [page, setPage] = useState(1);
  const stats = useResource(useCallback(() => getOverview(page), [page]));
  const data = stats.data;
  const pages = data
    ? Math.max(1, Math.ceil(data.low_stock_count / data.page_size))
    : 1;
  return (
    <div className="mx-overview">
      <div className="mx-bar">
        <div>
          <h2>Store overview</h2>
          <p className="muted">Orders, catalogue and inventory at a glance.</p>
        </div>
        <button
          className="button"
          disabled={stats.loading}
          onClick={stats.reload}
        >
          <RefreshCw size={17} />
          {stats.loading ? 'Refreshing…' : 'Refresh overview'}
        </button>
      </div>
      {stats.loading && <p role="status">Loading store overview…</p>}
      {stats.error && (
        <p role="alert">
          {stats.error}{' '}
          <button className="text-button" onClick={stats.reload}>
            Try again
          </button>
        </p>
      )}
      {data && (
        <>
          <div className="mx-overview-metrics" aria-label="Store statistics">
            {[
              {
                label: 'Total orders',
                value: data.total_orders,
                Icon: ClipboardList,
                note: 'All customer orders',
                action: () => onOrders(),
              },
              {
                label: 'Pending orders',
                value: data.pending_orders,
                Icon: Clock3,
                note: 'Awaiting processing',
                action: () => onOrders('pending'),
              },
              {
                label: 'Product count',
                value: data.product_count,
                Icon: Package,
                note: 'Active and inactive products',
                action: () => onProducts(),
              },
              {
                label: 'Low stock alerts',
                value: data.low_stock_count,
                Icon: AlertTriangle,
                note:
                  'Active products · ' +
                  data.low_stock_threshold +
                  ' or fewer units',
              },
            ].map(({ label, value, Icon, note, action }) => (
              <div className="mx-overview-metric" key={label}>
                <div>
                  <span>{label}</span>
                  <Icon size={21} />
                </div>
                <strong>{value.toLocaleString()}</strong>
                <small>{note}</small>
                {action && (
                  <button className="text-button" onClick={action}>
                    View {label === 'Product count' ? 'products' : 'orders'}{' '}
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <section className="mx-overview-stock" aria-labelledby="stock-alerts">
            <div className="mx-bar">
              <div>
                <h2 id="stock-alerts">Low stock alerts</h2>
                <p className="muted">
                  Active products with {data.low_stock_threshold} or fewer
                  units. Out-of-stock products appear first.
                </p>
              </div>
              <span className="mx-stock-total">
                {data.low_stock_count} products
              </span>
            </div>
            {!data.low_stock_items.length && (
              <p>
                {data.low_stock_count
                  ? 'No alerts on this page. Use Previous to return to the list.'
                  : 'Stock looks healthy. No active products are below the alert threshold.'}
              </p>
            )}
            {data.low_stock_items.map((product) => (
              <div className="mx-overview-stock-row" key={product.id}>
                <div className="mx-stock-image">
                  <CatalogImage src={product.image} alt="" loading="lazy" />
                </div>
                <div className="mx-stock-name">
                  <strong>{product.name}</strong>
                  <small>{product.sku}</small>
                </div>
                <span
                  className="mx-stock-level"
                  data-empty={product.stock === 0}
                >
                  {product.stock === 0
                    ? 'Out of stock'
                    : product.stock + ' left'}
                </span>
                <button
                  className="button"
                  onClick={() => onProducts(product.sku)}
                >
                  Manage stock <ArrowRight size={14} />
                </button>
              </div>
            ))}
            {(pages > 1 || page > 1) && (
              <div className="mx-end">
                <button
                  className="button"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {page} of {pages}
                </span>
                <button
                  className="button"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
