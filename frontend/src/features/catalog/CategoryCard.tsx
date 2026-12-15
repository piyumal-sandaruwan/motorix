import { ArrowUpRight } from 'lucide-react';
import { CatalogImage } from './CatalogImage';
import type { CatalogCategory } from '../../types/catalog';
export function CategoryCard({
  category,
  active,
  onSelect,
  duplicate = false,
}: {
  category: CatalogCategory;
  active?: boolean;
  duplicate?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      className={`category-card ${active ? 'active' : ''}`}
      onClick={onSelect}
      aria-pressed={active}
      tabIndex={duplicate ? -1 : undefined}
      aria-hidden={duplicate || undefined}
    >
      <CatalogImage src={category.image} alt="" loading="lazy" />
      <span>
        {category.name}
        <ArrowUpRight size={17} />
      </span>
    </button>
  );
}
