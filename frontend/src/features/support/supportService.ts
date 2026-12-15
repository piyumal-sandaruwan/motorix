import {
  redactReferences,
  trackOrders,
  type TrackingResult,
} from './orderTracking';

const base = (
  import.meta.env.VITE_AI_BASE_URL || 'http://127.0.0.2:8001/api/v1'
).replace(/\/+$/, '');

interface ProductHit {
  id: string;
  name: string;
  sku: string;
  price_lkr: number;
  stock: number;
  fitment?: string;
}

export interface Exchange extends TrackingResult {
  message: string;
  products?: ProductHit[];
  tracking?: boolean;
}

const errors: Record<number, string> = {
  422: 'Check your message and try again. Use up to 2,000 characters.',
  429: 'Motorix AI has reached its request limit. Wait a little before retrying.',
  502: 'Gemini could not generate a reply. Please try again.',
  503: 'Motorix AI is temporarily unavailable. Please try again later.',
  504: 'The reply took too long. Please try again.',
};

export class SupportError extends Error {}

export async function sendMessage(
  message: string,
  history: Exchange[],
  signal: AbortSignal,
): Promise<Exchange> {
  const timeout = AbortSignal.timeout(35000);
  let response: Response;
  try {
    response = await fetch(base + '/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({
        message: redactReferences(message),
        history: history
          .slice(-4)
          .map(({ message, reply, products, tracking }) => ({
            message: redactReferences(message),
            // Only carry product references forward. Prices and stock must be looked up again.
            reply: [
              tracking ? 'Customer requested order tracking.' : reply,
              ...(products ?? []).map((p) => p.name + ' (' + p.sku + ')'),
            ]
              .join('\n')
              .slice(0, 8000),
          })),
      }),
      signal: AbortSignal.any([timeout, signal]),
    });
  } catch {
    throw new SupportError(
      timeout.aborted
        ? errors[504]
        : 'Cannot reach Motorix AI. Check your connection and try again.',
    );
  }
  const data = await response.json().catch(() => null);
  if (data?.code === 'catalogue_unavailable')
    throw new SupportError(
      "I couldn't check live products, prices or stock. Please try again.",
    );
  if (!response.ok)
    throw new SupportError(
      errors[response.status] ?? 'Motorix AI could not complete your request.',
    );
  if (
    data?.success !== true ||
    typeof data.reply !== 'string' ||
    !data.reply.trim()
  )
    throw new SupportError(errors[502]);
  if (data.order_lookup) {
    const scope = data.order_lookup;
    if (
      scope !== 'latest' &&
      scope !== 'recent' &&
      scope !== 'specific' &&
      scope !== 'follow_up'
    )
      throw new SupportError(errors[502]);
    signal.throwIfAborted();
    const previous = history
      .slice()
      .reverse()
      .find((turn) => turn.tracking)?.orders;
    try {
      const result = await trackOrders(scope, message, previous, signal);
      return { message, tracking: true, ...result };
    } catch {
      throw new SupportError('I couldn’t check your orders. Please try again.');
    }
  }
  return { message, reply: data.reply.trim(), products: data.products };
}
