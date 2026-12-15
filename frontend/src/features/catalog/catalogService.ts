import { useCallback, useEffect, useState } from 'react';
import { request, errorMessage } from '../../api/client';
import type {
  Filters,
  Results,
  Product,
  CatalogCategory,
  Vehicle,
} from '../../types/catalog';

export const getCategories = () =>
  request<CatalogCategory[]>('/categories', {});
export const getVehicles = () => request<Vehicle[]>('/vehicles', {});

export function useResource<T>(load: (() => Promise<T>) | null, delay = 0) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(!!load);
  const [error, setError] = useState('');
  const [version, retry] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(!!load);
    setError('');
    setData(undefined);
    if (!load) return;
    const timer = setTimeout(() => {
      load()
        .then((value) => {
          if (current) setData(value);
        })
        .catch((e) => {
          if (current) setError(errorMessage(e));
        })
        .finally(() => {
          if (current) setLoading(false);
        });
    }, delay);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [load, delay, version]);
  return { data, loading, error, reload: () => retry((n) => n + 1) };
}

// Resolve saved SKUs in bounded batches, independent of the current results page.
export function useSavedProducts(skus: string[]) {
  const key = JSON.stringify(skus);
  return useResource(
    useCallback(async () => {
      const codes: string[] = JSON.parse(key);
      const items: Product[] = [];
      for (let i = 0; i < codes.length; i += 20) {
        const group = codes.slice(i, i + 20);
        const params = new URLSearchParams({ page_size: '20' });
        for (const sku of group) params.append('sku', sku);
        const result = await request<Results>('/products?' + params, {});
        items.push(...result.items.filter((p) => group.includes(p.sku)));
      }
      return items;
    }, [key]),
  );
}

export function useStorefront(
  active: boolean,
  filters: Filters,
  favorites: string[] | null,
) {
  const categories = useResource(active ? getCategories : null);
  const vehicles = useResource(active ? getVehicles : null);
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page), page_size: '12' });
  if (filters.category !== 'All') params.set('category', filters.category);
  if (filters.query.trim()) params.set('q', filters.query.trim());
  if (filters.vehicle)
    for (const [key, value] of Object.entries(filters.vehicle))
      params.set(key, String(value));
  const path = '/products?' + params;
  const load = useCallback(() => request<Results>(path, {}), [path]);
  const results = useResource(
    active && !favorites ? load : null,
    filters.query ? 220 : 0,
  );
  const saved = useSavedProducts(active && favorites ? favorites : []);
  const source = favorites ? saved : results;
  const items = favorites ? saved.data : results.data?.items;
  return {
    categories,
    vehicles,
    items: items ?? [],
    total: favorites ? items?.length : results.data?.total,
    pages: favorites ? 1 : (results.data?.pages ?? 1),
    page,
    setPage,
    loading: source.loading,
    error: source.error,
    reload: source.reload,
  };
}
