import { authenticatedRequest } from '../auth/store';

export interface AdminOverview {
  total_orders: number;
  pending_orders: number;
  product_count: number;
  low_stock_count: number;
  low_stock_threshold: number;
  low_stock_items: {
    id: string;
    name: string;
    sku: string;
    stock: number;
    image: string | null;
  }[];
  page: number;
  page_size: number;
}
export function getOverview(page: number) {
  return authenticatedRequest<AdminOverview>(
    '/admin/overview?' +
      new URLSearchParams({ page: String(page), page_size: '10' }),
  );
}
