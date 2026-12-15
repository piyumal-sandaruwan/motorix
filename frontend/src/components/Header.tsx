import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth/store';
import { AccountBadge } from './AccountBadge';
import { CarFront, Heart, Menu, Search, ShoppingCart, X } from 'lucide-react';
import { useState } from 'react';
import { useCart } from '../features/cart/store';
export function Header({
  onSubmitSearch,
  query,
  onSearch,
  onCart,
  onFavorites,
  onSupport,
}: {
  onSubmitSearch: () => void;
  query: string;
  onSearch: (q: string) => void;
  onCart: () => void;
  onFavorites: () => void;
  onSupport: () => void;
}) {
  const { user, checking, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const quantities = useCart((s) => s.quantities);
  const count = Object.values(quantities).reduce((a, b) => a + b, 0);
  return (
    <header className="header">
      <div className="shell nav">
        <Link className="brand" to="/#home">
          <CarFront size={30} />
          <span>
            Motor<i>ix</i>
          </span>
        </Link>
        <form
          role="search"
          className="nav-search"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitSearch();
            setMenu(false);
          }}
        >
          <Search size={17} />
          <input
            aria-label="Search products"
            maxLength={100}
            placeholder="Search part or number"
            value={query}
            onChange={(e) => onSearch(e.target.value)}
          />
        </form>
        <button
          className="icon-btn mobile-menu"
          aria-label="Toggle navigation"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav
          className={menu ? 'nav-links open' : 'nav-links'}
          aria-label="Main navigation"
        >
          <Link to="/#home" onClick={() => setMenu(false)}>
            Home
          </Link>
          <Link to="/#catalog" onClick={() => setMenu(false)}>
            Shop
          </Link>
          <Link to="/#categories" onClick={() => setMenu(false)}>
            Categories
          </Link>
          <Link to="/#garage" onClick={() => setMenu(false)}>
            Garage
          </Link>
          <button
            onClick={() => {
              onSupport();
              setMenu(false);
            }}
          >
            Support
          </button>
          <div className="auth-actions">
            {checking ? (
              <span role="status">Checking…</span>
            ) : user ? (
              <>
                <AccountBadge user={user} onClick={() => setMenu(false)} />
                <button
                  onClick={() => {
                    logout();
                    setMenu(false);
                  }}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMenu(false)}>
                  Login
                </Link>
                <Link
                  className="auth-create"
                  to="/register"
                  onClick={() => setMenu(false)}
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </nav>
        <div className="nav-actions">
          <button
            className="icon-btn"
            aria-label="Show wishlist"
            onClick={onFavorites}
          >
            <Heart size={21} />
          </button>
          <button
            className="icon-btn cart-icon"
            aria-label={`Open cart, ${count} items`}
            onClick={onCart}
          >
            <ShoppingCart size={22} />
            {count > 0 && <span>{count}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}
