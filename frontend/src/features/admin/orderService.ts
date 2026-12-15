import { authenticatedRequest } from '../auth/store';
import type { Order } from '../customer/orders';

export const orderStatuses = [
  'pending',
  'processing',
  'shipped',
  'delivered',
] as const;
export type OrderStatus = (typeof orderStatuses)[number];
export const orderPageSize = 25;

export function getAdminOrders(page: number, query: string, status: string) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(orderPageSize),
    q: query.trim(),
    status,
  });
  return authenticatedRequest<Order[]>('/orders/admin/all?' + params);
}
export function nextOrderStatus(status: string): OrderStatus | undefined {
  const index = orderStatuses.findIndex((value) => value === status);
  return index >= 0 ? orderStatuses[index + 1] : undefined;
}
export function updateOrderStatus(id: string, status: OrderStatus) {
  return authenticatedRequest<Order>(
    '/orders/admin/' + encodeURIComponent(id) + '/status',
    {
      method: 'PATCH',
      body: { status },
    },
  );
}
