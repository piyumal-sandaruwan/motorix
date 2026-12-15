import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AccountBadge } from '../../components/AccountBadge';
import {
  CarFront,
  ClipboardList,
  Layers,
  LayoutDashboard,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { errorMessage } from '../../api/client';
import { useAuth } from '../auth/store';
import {
  catalog,
  singular,
  vehicleName,
  type Category,
  type Entry,
  type Results,
  type Section,
  type Vehicle,
} from './catalog';
import { Editor } from './Editor';
import { Orders } from './Orders';
import { Overview } from './Overview';
import './admin.css';

const tabs = [
  ['products', Package],
  ['categories', Layers],
  ['vehicles', CarFront],
] as const;
export function Dashboard() {
  const { user, logout } = useAuth();
  const [view, setView] = useState<'overview' | 'catalogue' | 'orders'>(
    'overview',
  );
  const [orderStatus, setOrderStatus] = useState('');
  const [section, setSection] = useState<Section>('products');
  const [categories, setCategories] = useState<Category[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [products, setProducts] = useState<Results>({
    items: [],
    page: 1,
    pages: 0,
    total: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editor, edit] = useState<{ entry?: Entry } | null>(null);
  const search = section === 'products' ? query.trim() : '';
  useEffect(() => {
    let current = true;
    setBusy(true);
    setError('');
    const timer = setTimeout(
      () => {
        Promise.all([
          catalog.products(page, search),
          catalog.categories(),
          catalog.vehicles(),
        ])
          .then(([result, c, v]) => {
            if (!current) return;
            setProducts(result);
            setCategories(c);
            setVehicles(v);
            if (!search) setTotal(result.total);
          })
          .catch((e) => {
            if (current) setError(errorMessage(e));
          })
          .finally(() => {
            if (current) setBusy(false);
          });
      },
      search ? 250 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [page, search, version]);
  function switchTo(next: Section) {
    setView('catalogue');
    setSection(next);
    setQuery('');
    setPage(1);
    setMessage('');
  }
  const counts = {
    products: total,
    categories: categories.length,
    vehicles: vehicles.length,
  };
  const rows: Entry[] =
    section === 'products'
      ? products.items
      : (section === 'categories' ? categories : vehicles).filter((v) =>
          Object.values(v)
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        );
  const missing = section === 'products' && !categories.length;
  return (
    <div className="mx-admin">
      <header>
        <div className="mx-wrap mx-bar">
          <Link to="/" className="brand">
            <CarFront />
            <span>
              Motor<i>ix</i>
            </span>
          </Link>
          <span>{user?.full_name}</span>
          <Link to="/">Storefront</Link>
          {user && <AccountBadge user={user} />}
          <button className="button" onClick={() => logout()}>
            Logout
          </button>
        </div>
      </header>
      <main className="mx-wrap">
        <div className="eyebrow">Administration</div>
        <h1>Motorix dashboard</h1>
        <nav aria-label="Admin sections">
          <button
            aria-pressed={view === 'overview'}
            onClick={() => setView('overview')}
          >
            <LayoutDashboard />
            <span>Overview</span>
          </button>
          {tabs.map(([key, Icon]) => (
            <button
              key={key}
              aria-pressed={view === 'catalogue' && section === key}
              onClick={() => switchTo(key)}
            >
              <Icon />
              <span>{key}</span>
              <strong>{counts[key]}</strong>
            </button>
          ))}
          <button
            aria-pressed={view === 'orders'}
            onClick={() => {
              setOrderStatus('');
              setView('orders');
            }}
          >
            <ClipboardList />
            <span>Orders</span>
          </button>
        </nav>
        {view === 'overview' ? (
          <Overview
            onOrders={(status = '') => {
              setOrderStatus(status);
              setView('orders');
            }}
            onProducts={(sku = '') => {
              switchTo('products');
              setQuery(sku);
            }}
          />
        ) : view === 'orders' ? (
          <Orders key={orderStatus} initialStatus={orderStatus} />
        ) : (
          <section>
            <div className="mx-bar">
              <h2>{section}</h2>
              <label className="mx-search">
                <Search size={18} />
                <input
                  type="search"
                  aria-label={'Search ' + section}
                  placeholder={'Search ' + section}
                  value={query}
                  maxLength={100}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                    setMessage('');
                  }}
                />
              </label>
              <button
                className="icon-btn"
                aria-label="Refresh catalogue"
                disabled={busy}
                onClick={() => {
                  setMessage('');
                  refresh((v) => v + 1);
                }}
              >
                <RefreshCw size={18} />
              </button>
              <button
                className="button primary"
                disabled={busy || !!error}
                onClick={() => (missing ? switchTo('categories') : edit({}))}
              >
                <Plus size={17} />
                {missing ? 'Set up categories' : 'Add ' + singular[section]}
              </button>
            </div>
            {message && <p role="status">{message}</p>}
            {busy ? (
              <p role="status">Loading catalogue…</p>
            ) : error ? (
              <p role="alert">
                {error}{' '}
                <button
                  className="text-button"
                  onClick={() => refresh((v) => v + 1)}
                >
                  Retry
                </button>
              </p>
            ) : (
              <>
                {!rows.length && (
                  <p>
                    {query
                      ? 'No matches found.'
                      : missing
                        ? 'Create a category before adding products.'
                        : 'No ' + section + ' yet.'}
                  </p>
                )}
                {rows.map((row) => (
                  <article key={row.id}>
                    <div>
                      <strong>
                        {'make' in row ? vehicleName(row) : row.name}
                      </strong>
                      <small>
                        {'sku' in row
                          ? [
                              row.brand,
                              row.sku,
                              row.part_number,
                              row.category_slug,
                            ].join(' · ')
                          : 'slug' in row
                            ? row.slug
                            : 'Chassis · ' +
                              (row.chassis_code || 'Unspecified')}
                      </small>
                    </div>
                    {'sku' in row ? (
                      <div className="mx-price">
                        <strong>
                          LKR {row.price_lkr.toLocaleString('en-US')}
                        </strong>
                        <small
                          className={
                            !row.active || !row.stock ? 'mx-warning' : ''
                          }
                        >
                          {row.active ? 'Active' : 'Inactive'} · {row.stock} in
                          stock
                        </small>
                      </div>
                    ) : 'slug' in row ? (
                      <span>{row.description}</span>
                    ) : null}
                    <button
                      className="button"
                      onClick={() => edit({ entry: row })}
                    >
                      <Pencil size={15} /> Edit
                    </button>
                  </article>
                ))}
                {section === 'products' && products.pages > 1 && (
                  <div className="mx-end">
                    <button
                      className="button"
                      disabled={page <= 1}
                      onClick={() => setPage(page - 1)}
                    >
                      Previous
                    </button>
                    {page} / {products.pages}
                    <button
                      className="button"
                      disabled={page >= products.pages}
                      onClick={() => setPage(page + 1)}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>
      {editor && view === 'catalogue' && (
        <Editor
          section={section}
          entry={editor.entry}
          vehicles={vehicles}
          categories={categories}
          close={() => edit(null)}
          saved={() => {
            edit(null);
            switchTo(section);
            setMessage('Saved ' + singular[section] + '.');
            refresh((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
