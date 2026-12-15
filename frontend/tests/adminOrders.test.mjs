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
const { getAdminOrders, updateOrderStatus, nextOrderStatus } =
  await vite.ssrLoadModule('/src/features/admin/orderService.ts');
globalThis.sessionStorage.getItem = () => 'mock-token';

test('authenticated order queries and status updates', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.headers.get('Authorization'), 'Bearer mock-token');
    calls.push({ url, ...init });
    return globalThis.Response.json(
      init.method === 'PATCH' ? { status: 'processing' } : [],
    );
  };
  await getAdminOrders(2, ' Test Customer ', 'pending');
  const url = new globalThis.URL(calls[0].url);
  assert.equal(url.pathname, '/api/v1/orders/admin/all');
  assert.equal(url.searchParams.get('page'), '2');
  assert.equal(url.searchParams.get('q'), 'Test Customer');
  assert.equal(url.searchParams.get('status'), 'pending');
  await updateOrderStatus('a'.repeat(24), 'processing');
  assert.equal(calls[1].method, 'PATCH');
  assert.deepEqual(JSON.parse(calls[1].body), { status: 'processing' });
  assert.equal(nextOrderStatus('pending'), 'processing');
  assert.equal(nextOrderStatus('shipped'), 'delivered');
  assert.equal(nextOrderStatus('delivered'), undefined);
  assert.equal(nextOrderStatus('unknown'), undefined);
  globalThis.fetch = async () =>
    globalThis.Response.json(
      { detail: 'Order changed. Refresh.' },
      { status: 409 },
    );
  await assert.rejects(
    updateOrderStatus('a'.repeat(24), 'processing'),
    /Order changed/,
  );
});
