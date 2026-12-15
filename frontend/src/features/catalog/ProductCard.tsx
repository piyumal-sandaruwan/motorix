import { Heart, ShoppingCart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { money } from '../../data/catalog';
import type { Product } from '../../types/catalog';
import { useCart } from '../cart/store';
import { CatalogImage } from './CatalogImage';

export function Favorite({ product: p }: { product: Product }) {
  const favorite = useCart((s) => s.favorites.includes(p.sku));
  const toggle = useCart((s) => s.toggleFavorite);
  return (
    <button
      className={'icon-btn favorite ' + (favorite ? 'selected' : '')}
      aria-label={
        (favorite ? 'Remove from' : 'Add to') + ' wishlist: ' + p.name
      }
      aria-pressed={favorite}
      onClick={() => toggle(p.sku)}
    >
      <Heart size={19} fill={favorite ? 'currentColor' : 'none'} />
    </button>
  );
}
export function Purchase({
  product: p,
  detail = false,
}: {
  product: Product;
  detail?: boolean;
}) {
  const quantity = useCart((s) => s.quantities[p.sku] || 0);
  const change = useCart((s) => s.change);
  return (
    <>
      <div className={'stock ' + (p.stock ? '' : 'sold-out')}>
        {p.stock ? p.stock + ' in stock' : 'Out of stock'}
      </div>
      <div className="product-bottom">
        <strong>{money(p.price_lkr)}</strong>
        <button
          className="button primary compact"
          disabled={quantity >= p.stock}
          aria-label={'Add ' + p.name + ' to cart'}
          onClick={() => change(p, 1)}
        >
          <ShoppingCart size={18} />
          {detail && 'Add to cart'}
          {quantity > 0 && <span>{quantity}</span>}
        </button>
      </div>
    </>
  );
}
export function ProductCard({
  product: p,
  category,
}: {
  product: Product;
  category?: string;
}) {
  const url = '/products/' + p.id;
  return (
    <article className="product-card">
      <div className="product-image">
        <Link to={url} aria-label={'View ' + p.name}>
          <CatalogImage src={p.images[0]} alt={p.name} loading="lazy" />
        </Link>
        <Favorite product={p} />
      </div>
      <div className="product-body">
        <small>
          {p.part_number} · {category ?? p.category_slug}
        </small>
        <h3>
          <Link to={url}>{p.name}</Link>
        </h3>
        <Purchase product={p} />
      </div>
    </article>
  );
}
