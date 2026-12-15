import { authenticatedRequest } from '../auth/store';
import type { Order } from '../customer/orders';

export interface CheckoutItem {
  product_id: string;
  quantity: number;
}
export interface DeliveryAddress {
  recipient_name: string;
  phone: string;
  address_line1: string;
  address_line2: string;
  city: string;
  postal_code: string;
}
export type Quote = Pick<
  Order,
  'items' | 'subtotal_lkr' | 'shipping_lkr' | 'total_lkr'
>;
export interface CheckoutPayload {
  shipping_address: DeliveryAddress;
  cart: { items: CheckoutItem[] };
  expected_total_lkr: number;
  request_id: string;
}
export const getQuote = (items: CheckoutItem[]) =>
  authenticatedRequest<Quote>('/orders/quote', { body: { items } });

export async function checkoutPayload(
  userId: string,
  items: CheckoutItem[],
  address: DeliveryAddress,
  total: number,
): Promise<{ payload: CheckoutPayload; storageKey: string }> {
  const body = {
    shipping_address: address,
    cart: { items },
    expected_total_lkr: total,
  };
  // Store only an opaque retry key and a hash. Delivery details stay in memory.
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(body)),
  );
  const hash = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  const storageKey = 'motorix.checkout.' + userId + '.' + hash;
  const request_id = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
  sessionStorage.setItem(storageKey, request_id);
  return { payload: { ...body, request_id }, storageKey };
}
export const placeOrder = (payload: CheckoutPayload) =>
  authenticatedRequest<Order>('/orders/checkout', { body: payload });

export const getOrder = (id: string) =>
  authenticatedRequest<Order>('/orders/' + encodeURIComponent(id));
