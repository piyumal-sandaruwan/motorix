import { useCallback, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { request } from '../../api/client';
import type { CatalogCategory, Product } from '../../types/catalog';
import { useResource } from './catalogService';
import { CategoryCard } from './CategoryCard';
import { ProductCard } from './ProductCard';

interface Picks {
  categories: CatalogCategory[];
  products: Product[];
}

interface StripProps {
  categories: CatalogCategory[];
  onCategory: (slug: string) => void;
}

function CategoryStrip({ categories, onCategory }: StripProps) {
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const moving = !reduced && !paused && categories.length > 1;
  // Fill at least one viewport before repeating the track for a seamless loop.
  const count = moving
    ? Math.ceil(6 / categories.length) * categories.length
    : categories.length;
  return (
    <section className="part-more" aria-labelledby="similar-title">
      <div className="section-heading">
        <h2 id="similar-title">Similar categories</h2>
        {!reduced && categories.length > 1 && (
          <button
            className="icon-btn"
            aria-label={
              paused ? 'Play category animation' : 'Pause category animation'
            }
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={17} /> : <Pause size={17} />}
          </button>
        )}
      </div>
      <div className={moving ? 'category-window moving' : 'category-window'}>
        <div
          className="category-track"
          style={{ animationDuration: count * 9 + 's' }}
        >
          {Array.from({ length: moving ? count * 2 : count }, (_, i) => {
            const category = categories[i % categories.length];
            return (
              <CategoryCard
                key={i}
                duplicate={i >= categories.length}
                category={category}
                onSelect={() => onCategory(category.slug)}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function Suggestions({
  id,
  onCategory,
}: {
  id: string;
  onCategory: StripProps['onCategory'];
}) {
  const { data, loading, error, reload } = useResource(
    useCallback(
      () =>
        request<Picks>(
          '/products/' + encodeURIComponent(id) + '/suggestions',
          {},
        ),
      [id],
    ),
  );
  if (loading)
    return (
      <p className="part-more muted" role="status">
        Finding more parts…
      </p>
    );
  if (error)
    return (
      <div className="part-more catalog-feedback" role="alert">
        {error}{' '}
        <button className="text-button" onClick={reload}>
          Retry suggestions
        </button>
      </div>
    );
  if (!data) return null;
  return (
    <>
      {data.categories.length > 0 && (
        <CategoryStrip categories={data.categories} onCategory={onCategory} />
      )}
      {data.products.length > 0 && (
        <section className="part-more" aria-labelledby="picks-title">
          <div className="section-heading">
            <h2 id="picks-title">You might also like</h2>
          </div>
          <div className="related-parts">
            {data.products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                category={
                  data.categories.find((c) => c.slug === product.category_slug)
                    ?.name
                }
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
