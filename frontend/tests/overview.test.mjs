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
const { getOverview } = await vite.ssrLoadModule(
  '/src/features/admin/overviewService.ts',
);
const { useAuth } = await vite.ssrLoadModule('/src/features/auth/store.ts');
globalThis.sessionStorage.getItem = () => 'mock-token';
test('overview uses an authenticated paginated API and surfaces errors', async () => {
  globalThis.fetch = async (url, init) => {
    const parsed = new globalThis.URL(url);
    assert.equal(parsed.pathname, '/api/v1/admin/overview');
    assert.equal(parsed.searchParams.get('page'), '3');
    assert.equal(parsed.searchParams.get('page_size'), '10');
    assert.equal(init.headers.get('Authorization'), 'Bearer mock-token');
    return globalThis.Response.json({
      total_orders: 205,
      product_count: 301,
      low_stock_count: 55,
    });
  };
  assert.equal((await getOverview(3)).total_orders, 205);
  globalThis.fetch = async () =>
    globalThis.Response.json(
      { detail: 'Service unavailable' },
      { status: 503 },
    );
  await assert.rejects(getOverview(1), /Service unavailable/);
  useAuth.setState({ user: { id: 'mock', role: 'admin' } });
  globalThis.fetch = async () =>
    globalThis.Response.json({ detail: 'Session expired' }, { status: 401 });
  await assert.rejects(getOverview(1), /Session expired/);
  assert.equal(useAuth.getState().user, null);
});
