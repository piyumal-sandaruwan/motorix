import { Minus, Plus, ShoppingBag } from 'lucide-react';
import { money } from '../../data/catalog';
import { useCart } from './store';
import { useSavedProducts } from '../catalog/catalogService';
import { CatalogImage } from '../catalog/CatalogImage';
import { Link } from 'react-router-dom';

export function CartPanel() {
  const { quantities, change, remove } = useCart();
  const codes = Object.keys(quantities);
  const { data, loading, error, reload } = useSavedProducts(codes);
  const items = data ?? [];
  const total = items.reduce(
    (sum, p) => sum + p.price_lkr * Math.min(p.stock, quantities[p.sku] ?? 0),
    0,
  );
  return (
    <>
      <h2>Your cart</h2>
      {!codes.length ? (
        <div className="empty">
          <ShoppingBag size={32} />
          <p>Your cart is empty.</p>
        </div>
      ) : loading ? (
        <p role="status">Checking availability…</p>
      ) : error ? (
        <p role="alert">
          {error}{' '}
          <button className="text-button" onClick={reload}>
            Retry
          </button>
        </p>
      ) : (
        <>
          {codes.map((code) => {
            const p = items.find((p) => p.sku === code);
            if (!p || !p.stock)
              return (
                <div key={code} className="cart-row">
                  {p?.name ?? code} · Unavailable{' '}
                  <button className="text-button" onClick={() => remove(code)}>
                    Remove
                  </button>
                </div>
              );
            const qty = quantities[code];
            return (
              <div className="cart-row" key={code}>
                <CatalogImage src={p.images[0]} alt="" />
                <div>
                  <strong>{p.name}</strong>
                  <p>{money(p.price_lkr)}</p>
                  {qty > p.stock && (
                    <small>
                      Only {p.stock} available.{' '}
                      <button
                        className="text-button"
                        onClick={() => change(p, 0)}
                      >
                        Update quantity
                      </button>
                    </small>
                  )}
                  <div className="quantity">
                    <button
                      aria-label={'Remove one ' + p.name}
                      onClick={() => change(p, -1)}
                    >
                      <Minus size={15} />
                    </button>
                    {qty}
                    <button
                      disabled={qty >= p.stock}
                      aria-label={'Add one ' + p.name}
                      onClick={() => change(p, 1)}
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div className="cart-total">
            <strong>Available subtotal</strong>
            <strong>{money(total)}</strong>
          </div>
          <p className="muted">
            Prices and availability are checked again at checkout.
          </p>
          <Link className="button primary" to="/checkout">
            Proceed to checkout
          </Link>
        </>
      )}
    </>
  );
}
