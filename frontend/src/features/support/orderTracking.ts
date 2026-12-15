import { useAuth } from '../auth/store';
import { getMyOrders, type Order } from '../customer/orders';

export type OrderSummary = Pick<
  Order,
  'order_number' | 'created_at' | 'status' | 'total_lkr'
> & {
  items: Pick<Order['items'][number], 'name' | 'quantity'>[];
};

export interface TrackingResult {
  reply: string;
  orders?: OrderSummary[];
  loginRequired?: boolean;
}

// The reference stays in the browser, including on follow-up turns.
const reference = /\bMTR-[a-z0-9-]+\b/gi;
export function redactReferences(message: string) {
  return message.replace(reference, '[order reference]');
}

export async function trackOrders(
  scope: 'latest' | 'recent' | 'specific' | 'follow_up',
  message: string,
  previous: OrderSummary[] | undefined,
  signal: AbortSignal,
): Promise<TrackingResult> {
  const { user, checking } = useAuth.getState();
  if (checking)
    return { reply: 'Please try again once your session is ready.' };
  if (!user)
    return {
      reply: 'Log in to check your orders and delivery status.',
      loginRequired: true,
    };
  if (user.role !== 'customer')
    return { reply: 'Order tracking is available in a customer account.' };

  const refs = message.match(reference) ?? [];
  const number =
    refs[0]?.toUpperCase() ??
    (scope === 'follow_up' && previous?.length === 1
      ? previous[0].order_number
      : undefined);
  if (
    refs.length > 1 ||
    (!number && (scope === 'specific' || scope === 'follow_up'))
  ) {
    return {
      reply:
        'Which order should I check? Enter one full MTR order number from My orders.',
    };
  }
  const mine = await getMyOrders();
  signal.throwIfAborted();
  if (useAuth.getState().user !== user) throw new Error('Session changed');
  if (!mine.length) return { reply: 'You have no orders yet.' };
  const selected = number
    ? mine.filter((order) => order.order_number.toUpperCase() === number)
    : mine.slice(0, scope === 'recent' ? 3 : 1);
  if (!selected.length)
    return {
      reply:
        'I couldn’t find that number in your 50 most recent orders. Check the full order number in My orders.',
    };

  const label = number
    ? 'Order status'
    : scope === 'recent'
      ? 'Recent orders'
      : 'Latest order';
  return {
    reply:
      label +
      ' · Motorix shows delivery status only. Courier location and arrival estimates are unavailable.',
    orders: selected.map(
      ({ order_number, status, created_at, total_lkr, items }) => ({
        order_number,
        status,
        created_at,
        total_lkr,
        items: items.map(({ name, quantity }) => ({ name, quantity })),
      }),
    ),
  };
}
