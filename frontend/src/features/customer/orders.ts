import { authenticatedRequest } from '../auth/store';

export interface Order {
  id: string;
  order_number: string;
  status: string;
  created_at: string;
  items: {
    product_id: string;
    name: string;
    sku: string;
    quantity: number;
    unit_price_lkr: number;
    line_total_lkr: number;
  }[];
  subtotal_lkr: number;
  shipping_lkr: number;
  total_lkr: number;
  shipping_address: {
    phone: string;
    recipient_name: string;
    address_line1: string;
    address_line2?: string | null;
    city: string;
    postal_code?: string | null;
  };
}

export function getMyOrders() {
  return authenticatedRequest<Order[]>('/orders/mine');
}

export const stages = ['pending', 'processing', 'shipped', 'delivered'];
const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });

export function orderDate(value: string) {
  // MongoDB can return UTC timestamps without a timezone suffix.
  const date = new Date(
    /(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z',
  );
  return Number.isNaN(date.valueOf())
    ? 'Date unavailable'
    : formatter.format(date);
}
