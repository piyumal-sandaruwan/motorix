import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { imageUrl } from './data/imageUrl';
import { CustomerDashboard } from './features/customer/CustomerDashboard';
import { Checkout, OrderConfirmation } from './features/checkout/Checkout';
import { AuthPage, ProtectedRoute } from './features/auth/AuthPages';
import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Headphones,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Dashboard } from './features/admin/Dashboard';
import { Reveal } from './components/Reveal';
import { Drawer } from './components/Drawer';
import { Hero } from './features/vehicle/Hero';
import { VehicleFilter } from './features/vehicle/VehicleFilter';
import { CategoryCard } from './features/catalog/CategoryCard';
import { ProductCard } from './features/catalog/ProductCard';
import { useStorefront } from './features/catalog/catalogService';
import { CartPanel } from './features/cart/CartPanel';
import { useCart } from './features/cart/store';
import { ProductDetails } from './features/catalog/ProductDetails';
import './features/catalog/catalog.css';
import type { Filters } from './types/catalog';
const SupportPanel = lazy(() => import('./features/support/SupportPanel'));
const initial: Filters = { category: 'All', query: '', vehicle: null };
export default function App() {
  const [filters, setFilters] = useState<Filters>(initial);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [panel, setPanel] = useState<'cart' | 'support' | null>(null);
  const favorites = useCart((s) => s.favorites);
  const location = useLocation();
  const catalog = useStorefront(
    location.pathname === '/',
    filters,
    favoritesOnly ? favorites : null,
  );
  const visible = catalog.items;
  const categories = catalog.categories.data ?? [];
  const toggleFavorite = useCart((s) => s.toggleFavorite);
  function reset() {
    setFilters(initial);
    setFavoritesOnly(false);
    catalog.setPage(1);
  }

  const navigate = useNavigate();
  useEffect(() => {
    setPanel(null);
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location]);
  function scrollCatalog() {
    if (location.pathname !== '/') return navigate('/#catalog');
    document.getElementById('catalog')?.scrollIntoView({ block: 'start' });
  }
  function select(category: string) {
    catalog.setPage(1);
    setFilters((f) => ({ ...f, category }));
    setFavoritesOnly(false);
    scrollCatalog();
  }
  if (/^\/admin(?:\/|$)/i.test(location.pathname))
    return (
      <Routes>
        <Route path="/admin/login" element={<AuthPage key="admin" admin />} />
        <Route element={<ProtectedRoute admin />}>
          <Route path="/admin/*" element={<Dashboard />} />
        </Route>
      </Routes>
    );
  return (
    <>
      <Header
        onSubmitSearch={scrollCatalog}
        query={filters.query}
        onSearch={(query) => {
          catalog.setPage(1);
          setFavoritesOnly(false);
          setFilters((f) => ({ ...f, query }));
        }}
        onCart={() => setPanel('cart')}
        onFavorites={() => {
          setFilters(initial);
          catalog.setPage(1);
          setFavoritesOnly((v) => !v);
          scrollCatalog();
        }}
        onSupport={() => setPanel('support')}
      />
      <Routes>
        <Route
          path="/products/:id"
          element={
            <ProductDetails
              onCategory={(category) => {
                reset();
                setFilters({ ...initial, category });
                scrollCatalog();
              }}
            />
          }
        />
        <Route path="/login" element={<AuthPage key="login" />} />
        <Route
          path="/register"
          element={<AuthPage key="register" register />}
        />
        <Route element={<ProtectedRoute />}>
          <Route path="/checkout" element={<Checkout />} />
          <Route
            path="/checkout/confirmation/:id"
            element={<OrderConfirmation />}
          />
          <Route path="/account" element={<CustomerDashboard />} />
        </Route>
        <Route
          path="*"
          element={
            <>
              <main>
                <Hero
                  onSelect={(category) => {
                    catalog.setPage(1);
                    const slug = category.toLowerCase();
                    setFilters({
                      ...initial,
                      category:
                        categories.find((c) => c.slug === slug)?.slug ??
                        categories.find((c) => c.name.toLowerCase() === slug)
                          ?.slug ??
                        slug,
                    });
                    setFavoritesOnly(false);
                    requestAnimationFrame(scrollCatalog);
                  }}
                />
                <div className="shell main-content">
                  <Reveal>
                    <VehicleFilter
                      categories={categories}
                      vehicles={catalog.vehicles.data ?? []}
                      key={JSON.stringify([filters.category, filters.vehicle])}
                      initialCategory={filters.category}
                      initialVehicle={filters.vehicle}
                      onApply={(vehicle, category) => {
                        catalog.setPage(1);
                        setFilters((f) => ({ ...f, vehicle, category }));
                        setFavoritesOnly(false);
                        scrollCatalog();
                      }}
                    />
                  </Reveal>
                  {catalog.vehicles.error && (
                    <p className="catalog-feedback" role="alert">
                      {catalog.vehicles.error}{' '}
                      <button
                        className="text-button"
                        onClick={catalog.vehicles.reload}
                      >
                        Retry vehicles
                      </button>
                    </p>
                  )}
                  <section id="categories" className="section">
                    <div className="section-heading">
                      <div>
                        <div className="eyebrow">Explore the essentials</div>
                        <h2>Shop by category</h2>
                      </div>
                      <a href="#catalog" onClick={reset}>
                        All parts <ArrowRight size={16} />
                      </a>
                    </div>
                    {catalog.categories.error ? (
                      <p className="catalog-feedback" role="alert">
                        {catalog.categories.error}{' '}
                        <button
                          className="text-button"
                          onClick={catalog.categories.reload}
                        >
                          Retry categories
                        </button>
                      </p>
                    ) : (
                      !categories.length &&
                      !catalog.categories.loading && (
                        <p className="muted">No categories available.</p>
                      )
                    )}
                    <div className="category-grid">
                      {catalog.categories.loading && (
                        <div className="catalog-feedback" role="status">
                          Loading categories…
                        </div>
                      )}
                      {categories.map((c, i) => (
                        <Reveal key={c.id} delay={Math.min(i * 0.05, 0.25)}>
                          <CategoryCard
                            category={c}
                            active={filters.category === c.slug}
                            onSelect={() => select(c.slug)}
                          />
                        </Reveal>
                      ))}
                    </div>
                  </section>
                  <section id="catalog" className="section">
                    <div className="section-heading">
                      <div>
                        <div className="eyebrow">Performance starts here</div>
                        <h2>
                          {favoritesOnly
                            ? 'Your wishlist'
                            : filters.category === 'All'
                              ? 'Featured products'
                              : (categories.find(
                                  (c) => c.slug === filters.category,
                                )?.name ?? filters.category)}
                        </h2>
                        <p>
                          {catalog.total === undefined
                            ? ''
                            : catalog.total +
                              (catalog.total === 1
                                ? ' product'
                                : ' products')}{' '}
                          {filters.vehicle
                            ? `· ${filters.vehicle.make} ${filters.vehicle.model} ${filters.vehicle.year}`
                            : ''}
                        </p>
                      </div>
                      <button className="text-button" onClick={reset}>
                        Reset filters <ArrowRight size={16} />
                      </button>
                    </div>
                    <div className="catalog-layout">
                      <div className="product-grid">
                        {visible.map((p, i) => (
                          <Reveal key={p.id} delay={Math.min(i * 0.05, 0.25)}>
                            <ProductCard
                              product={p}
                              category={
                                categories.find(
                                  (c) => c.slug === p.category_slug,
                                )?.name
                              }
                            />
                          </Reveal>
                        ))}
                        {catalog.loading &&
                          Array.from({ length: 3 }, (_, i) => (
                            <div className="part-skeleton" key={i}>
                              {i === 0 && (
                                <span role="status">Loading parts…</span>
                              )}
                            </div>
                          ))}
                        {catalog.error ? (
                          <div role="alert" className="catalog-feedback">
                            {catalog.error}{' '}
                            <button
                              className="text-button"
                              onClick={catalog.reload}
                            >
                              Try again
                            </button>
                          </div>
                        ) : (
                          !catalog.loading &&
                          !visible.length && (
                            <div className="empty">
                              {favoritesOnly
                                ? 'No available parts in your wishlist.'
                                : 'No matching parts. Try another filter.'}
                            </div>
                          )
                        )}
                        {favoritesOnly &&
                          !catalog.loading &&
                          !catalog.error &&
                          favorites
                            .filter(
                              (code) => !visible.some((p) => p.sku === code),
                            )
                            .map((code) => (
                              <div className="catalog-feedback" key={code}>
                                {code} · Unavailable{' '}
                                <button
                                  className="text-button"
                                  onClick={() => toggleFavorite(code)}
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                        {catalog.pages > 1 && (
                          <nav
                            className="parts-pagination"
                            aria-label="Catalogue pages"
                          >
                            <button
                              className="button secondary"
                              disabled={catalog.page <= 1}
                              onClick={() => {
                                catalog.setPage((n) => n - 1);
                                scrollCatalog();
                              }}
                            >
                              Previous
                            </button>
                            {catalog.page} / {catalog.pages}
                            <button
                              className="button secondary"
                              disabled={catalog.page >= catalog.pages}
                              onClick={() => {
                                catalog.setPage((n) => n + 1);
                                scrollCatalog();
                              }}
                            >
                              Next
                            </button>
                          </nav>
                        )}
                      </div>
                      <Reveal className="support-promo">
                        <div className="ai-art">
                          <img
                            src={imageUrl('/images/assistant-premium.webp')}
                            alt="Motorix virtual assistant illustration"
                          />
                        </div>
                        <div className="ai-copy">
                          <div className="eyebrow">
                            <Bot size={16} /> AI CUSTOMER SUPPORT
                          </div>
                          <h2>Not sure what fits?</h2>
                          <p>
                            Ask about parts, vehicle fitment and what to check
                            before you buy.
                          </p>
                          <button
                            className="button primary"
                            onClick={() => setPanel('support')}
                          >
                            Ask Motorix AI <ArrowRight size={17} />
                          </button>
                          <small>
                            Powered by Gemini · Live prices and stock
                          </small>
                        </div>
                      </Reveal>
                    </div>
                  </section>
                  <section className="benefits" aria-label="Store goals">
                    {[
                      {
                        Icon: ShieldCheck,
                        title: 'Quality parts',
                        text: 'Designed for trusted sourcing',
                      },
                      {
                        Icon: Truck,
                        title: 'Fast delivery',
                        text: 'Planned nationwide shipping',
                      },
                      {
                        Icon: CheckCircle2,
                        title: 'Fitment first',
                        text: 'Vehicle-aware catalogue',
                      },
                      {
                        Icon: Headphones,
                        title: 'Expert support',
                        text: 'AI and human assistance',
                      },
                    ].map(({ Icon, title, text }) => (
                      <div key={title}>
                        <Icon size={29} />
                        <span>
                          <strong>{title}</strong>
                          <small>{text}</small>
                        </span>
                      </div>
                    ))}
                  </section>
                </div>
              </main>
            </>
          }
        />
      </Routes>
      {(location.pathname === '/' ||
        location.pathname.startsWith('/products/')) && (
        <Footer onShop={reset} onSupport={() => setPanel('support')} />
      )}
      <button
        className="floating-chat"
        onClick={() => setPanel('support')}
        aria-label="Open AI customer support"
      >
        <Bot size={25} />
        <span>Ask AI</span>
      </button>
      {panel && (
        <Drawer
          label={panel === 'cart' ? 'Shopping cart' : 'Customer support'}
          onClose={() => setPanel(null)}
        >
          {panel === 'cart' ? (
            <CartPanel />
          ) : (
            <Suspense fallback={<p role="status">Loading Motorix AI…</p>}>
              <SupportPanel />
            </Suspense>
          )}
        </Drawer>
      )}
    </>
  );
}
