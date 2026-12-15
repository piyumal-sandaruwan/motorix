import { Link } from 'react-router-dom';
import { CarFront } from 'lucide-react';
import { useAuth } from '../features/auth/store';
import './footer.css';

export function Footer({
  onSupport,
  onShop,
}: {
  onSupport: () => void;
  onShop: () => void;
}) {
  const user = useAuth((s) => s.user);
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-columns">
          <div>
            <Link className="brand" to="/#home">
              <CarFront size={28} />
              <span>
                Motor<i>ix</i>
              </span>
            </Link>
            <p>
              Vehicle parts. Intelligent support.
              <br />
              Built for the road ahead.
            </p>
          </div>
          <nav aria-label="Shop links">
            <strong>Shop</strong>
            <Link to="/#catalog" onClick={onShop}>
              All parts
            </Link>
            <Link to="/#categories">Categories</Link>
            <Link to="/#garage">Find your fit</Link>
          </nav>
          <nav aria-label="Account links">
            <strong>Account</strong>
            {user ? (
              <Link to={user.role === 'admin' ? '/admin' : '/account'}>
                {user.role === 'admin' ? 'Admin dashboard' : 'My orders'}
              </Link>
            ) : (
              <>
                <Link to="/login">Login</Link>
                <Link to="/register">Create account</Link>
              </>
            )}
            <button onClick={onSupport}>Contact support</button>
          </nav>
        </div>
        <small>© {new Date().getFullYear()} Motorix</small>
      </div>
    </footer>
  );
}
