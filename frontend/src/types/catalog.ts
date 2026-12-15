export interface Fitment {
  make: string;
  model: string;
  year: number;
  engine: string | null;
  chassis_code: string | null;
}
export interface Vehicle extends Fitment {
  id: string;
}
export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
}
export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  part_number: string;
  category_slug: string;
  brand: string;
  description: string;
  price_lkr: number;
  stock: number;
  images: string[];
  fitments: Fitment[];
  active: boolean;
}
export interface Results {
  items: Product[];
  total: number;
  pages: number;
  page: number;
}
export function vehicleName(v: Fitment) {
  return [v.make, v.model, v.year, v.engine, v.chassis_code]
    .filter(Boolean)
    .join(' ');
}
export type Category =
  'Brakes' | 'Engine' | 'Suspension' | 'Lighting' | 'Wheels' | 'Batteries';
export interface Filters {
  category: string;
  query: string;
  vehicle:
    | (Pick<Fitment, 'make' | 'model' | 'year'> & {
        engine?: string;
        chassis_code?: string;
      })
    | null;
}
