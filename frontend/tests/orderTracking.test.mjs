import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
globalThis.sessionStorage = { getItem: () => null, removeItem: () => {} };
globalThis.window = { clearTimeout: globalThis.clearTimeout };
const { useAuth } = await vite.ssrLoadModule('/src/features/auth/store.ts');
const { sendMessage } = await vite.ssrLoadModule(
  '/src/features/support/supportService.ts',
);
globalThis.sessionStorage.getItem = () => 'mock-token';

const customer = { id: 'customer-a', role: 'customer' };
const order = {
  order_number: 'MTR-20261212-ABCDEF',
  status: 'shipped',
  total_lkr: 3000,
  created_at: '2026-12-12',
  items: [{ name: 'Private part', quantity: 2 }],
  shipping_address: { phone: 'private-phone' },
};
function send(message, history = []) {
  return sendMessage(message, history, new globalThis.AbortController().signal);
}

test('private read-only order tracking', async () => {
  let scope = 'latest';
  let records = [order];
  let reads = 0;
  let status = 200;
  globalThis.fetch = async (url, init) => {
    if (url.endsWith('/chat')) {
      assert.equal(init.method, 'POST');
      assert.doesNotMatch(
        JSON.stringify(init),
        /mock-token|MTR-|Private part|private-phone|shipped/,
      );
      return globalThis.Response.json({
        success: true,
        reply: 'Track',
        order_lookup: scope,
      });
    }
    assert.ok(url.endsWith('/orders/mine'));
    assert.equal(init.method, 'GET');
    assert.equal(init.headers.get('Authorization'), 'Bearer mock-token');
    reads++;
    return globalThis.Response.json(records, { status });
  };
  assert.equal((await send('Track my order')).loginRequired, true);
  useAuth.setState({ user: { id: 'admin', role: 'admin' } });
  assert.equal((await send('Track my order')).orders, undefined);
  assert.equal(reads, 0);
  useAuth.setState({ user: customer });
  const latest = await send('Track my order');
  assert.equal(latest.orders[0].status, 'shipped');
  assert.equal(latest.orders[0].shipping_address, undefined);
  scope = 'specific';
  const specific = await send('Track ' + order.order_number.toLowerCase());
  assert.equal(specific.orders[0].order_number, order.order_number);
  assert.equal((await send('Track MTR-20261212-FFFFFF')).orders, undefined);
  scope = 'follow_up';
  records = [
    { ...order, order_number: 'MTR-20261214-123456' },
    { ...order, status: 'delivered' },
  ];
  const updated = await send('Has it arrived?', [specific]);
  assert.equal(updated.orders[0].status, 'delivered');
  scope = 'recent';
  assert.equal((await send('My orders')).orders.length, 2);
  records = [];
  assert.match((await send('My orders')).reply, /no orders/);
  status = 503;
  await assert.rejects(send('My orders'), /check your orders/);
  status = 401;
  await assert.rejects(send('My orders'), /check your orders/);
  assert.equal(useAuth.getState().user, null);
});
