import { getCategories, getVehicles } from '../catalog/catalogService';
import { authenticatedRequest } from '../auth/store';

import type {
  CatalogCategory as Category,
  Fitment,
  Product,
  Vehicle,
  Results,
} from '../../types/catalog';
export type { Category, Fitment, Product, Vehicle, Results };
export { vehicleName } from '../../types/catalog';
export type Entry = Product | Vehicle | Category;
export type Section = 'products' | 'categories' | 'vehicles';
export const singular = {
  products: 'product',
  categories: 'category',
  vehicles: 'vehicle',
};
export function fitment(v: Fitment): Fitment {
  const { make, model, year, engine, chassis_code } = v;
  return {
    make,
    model,
    year,
    engine: engine || null,
    chassis_code: chassis_code || null,
  };
}
function admin<T>(path: string, body?: object, method?: 'PUT' | 'PATCH') {
  return authenticatedRequest<T>('/admin/' + path, { body, method });
}
export const catalog = {
  products: (page: number, q: string) =>
    admin<Results>(
      'products?' + new URLSearchParams({ page: String(page), q }),
    ),
  categories: getCategories,
  vehicles: getVehicles,
  upload: (body: File, kind: 'product' | 'asset' = 'product') =>
    authenticatedRequest<{ path: string }>('/admin/images?kind=' + kind, {
      body,
    }),
  save: (section: Section, body: object, id?: string) =>
    admin<Entry>(
      section + (id ? '/' + id : ''),
      body,
      id ? (section === 'products' ? 'PATCH' : 'PUT') : undefined,
    ),
};
