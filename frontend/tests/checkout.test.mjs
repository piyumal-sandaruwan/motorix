import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { webcrypto } from 'node:crypto';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
const storage = new Map();
globalThis.sessionStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
};
globalThis.localStorage = globalThis.sessionStorage;
globalThis.window = { clearTimeout: globalThis.clearTimeout, localStorage: globalThis.localStorage };
globalThis.crypto ??= webcrypto;
const { useAuth } = await vite.ssrLoadModule('/src/features/auth/store.ts');
const { useCart } = await vite.ssrLoadModule('/src/features/cart/store.ts');
const { checkoutPayload, getQuote, placeOrder } = await vite.ssrLoadModule(
  '/src/features/checkout/checkoutService.ts',
);
const items = [{ product_id: 'a'.repeat(24), quantity: 2 }];
const address = {
  recipient_name: 'Test Customer',
  phone: '0771234567',
  address_line1: '10 Test Road',
  address_line2: '',
  city: 'Colombo',
  postal_code: '',
};

test('retries preserve request identity without storing delivery details', async () => {
  const first = await checkoutPayload('customer-a', items, address, 2500);
  const retry = await checkoutPayload('customer-a', items, address, 2500);
  assert.equal(first.payload.request_id, retry.payload.request_id);
  assert.notEqual(
    first.payload.request_id,
    (await checkoutPayload('customer-b', items, address, 2500)).payload
      .request_id,
  );
  assert.notEqual(
    first.payload.request_id,
    (await checkoutPayload('customer-a', items, address, 3000)).payload
      .request_id,
  );
  assert.doesNotMatch(
    JSON.stringify([...storage]),
    /Test Road|0771234567|Colombo/,
  );
});

test('checkout uses authenticated quote and placement APIs', async () => {
  storage.set('motorix.access_token', 'mock-token');
  useAuth.setState({ user: { id: 'customer-a', role: 'customer' } });
  const requested = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.get('Authorization'), 'Bearer mock-token');
    requested.push({ url, body: JSON.parse(init.body) });
    return globalThis.Response.json({ total_lkr: 2500 });
  };
  await getQuote(items);
  assert.ok(requested[0].url.endsWith('/orders/quote'));
  assert.deepEqual(requested[0].body, { items });
  const { payload } = await checkoutPayload('customer-a', items, address, 2500);
  await placeOrder(payload);
  assert.ok(requested[1].url.endsWith('/orders/checkout'));
  assert.deepEqual(requested[1].body, payload);
  globalThis.fetch = async () =>
    globalThis.Response.json(
      { detail: 'Prices have changed. Review your updated total.' },
      { status: 409 },
    );
  await assert.rejects(placeOrder(payload), /Prices have changed/);
  globalThis.fetch = async () =>
    globalThis.Response.json({ detail: 'Session expired' }, { status: 401 });
  await assert.rejects(placeOrder(payload), /Session expired/);
  assert.equal(useAuth.getState().user, null);
});

test('successful checkout removes ordered quantities and preserves other cart items and wishlist', () => {
  useCart.setState({
    quantities: { 'TEST-BR': 3, 'TEST-WH': 1 },
    favorites: ['TEST-BR'],
  });
  useCart.getState().completeCheckout({ 'TEST-BR': 2 });
  assert.deepEqual(useCart.getState().quantities, {
    'TEST-BR': 1,
    'TEST-WH': 1,
  });
  assert.deepEqual(useCart.getState().favorites, ['TEST-BR']);
});
