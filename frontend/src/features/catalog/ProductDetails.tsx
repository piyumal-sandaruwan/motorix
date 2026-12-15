import { useCallback, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { request } from '../../api/client';
import { vehicleName, type Product } from '../../types/catalog';
import { useResource } from './catalogService';
import { CatalogImage } from './CatalogImage';
import { Favorite, Purchase } from './ProductCard';
import { Suggestions } from './Suggestions';

export function ProductDetails({
  onCategory,
}: {
  onCategory: (slug: string) => void;
}) {
  const { id } = useParams();
  const { data, loading, error, reload } = useResource(
    useCallback(
      () => request<Product>('/products/' + encodeURIComponent(id ?? ''), {}),
      [id],
    ),
  );
  return (
    <main className="shell part-page">
      <Link className="back-parts" to="/#catalog">
        <ArrowLeft size={18} />
        Back to parts
      </Link>
      {loading ? (
        <div className="part-skeleton" role="status">
          Loading product…
        </div>
      ) : error ? (
        <div role="alert">
          {error}{' '}
          <button className="text-button" onClick={reload}>
            Retry
          </button>
        </div>
      ) : (
        data && (
          <>
            <Detail key={data.id} product={data} />
            <Suggestions
              key={'suggestions-' + data.id}
              id={data.id}
              onCategory={onCategory}
            />
          </>
        )
      )}
    </main>
  );
}
function Detail({ product: p }: { product: Product }) {
  const [index, setIndex] = useState(0);
  return (
    <article className="part-detail">
      <div>
        <div className="part-photo">
          <CatalogImage src={p.images[index]} alt={p.name} />
          <Favorite product={p} />
        </div>
        {p.images.length > 1 && (
          <div className="part-thumbs">
            {p.images.map((url, i) => (
              <button
                key={i}
                aria-label={'View image ' + (i + 1)}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
              >
                <CatalogImage src={url} alt="" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="part-info">
        <div className="eyebrow">
          {p.brand} / {p.category_slug.replaceAll('-', ' ')}
        </div>
        <h1>{p.name}</h1>
        <small>
          Part number {p.part_number} · SKU {p.sku}
        </small>
        <p>{p.description}</p>
        <Purchase product={p} detail />
        <h2>Vehicle compatibility</h2>
        {p.fitments.length ? (
          <ul>
            {p.fitments.map((v, i) => (
              <li key={i}>{vehicleName(v)}</li>
            ))}
          </ul>
        ) : (
          <p>
            Fitment information is unavailable. Check your part number before
            ordering.
          </p>
        )}
      </div>
    </article>
  );
}
