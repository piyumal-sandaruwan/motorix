import { Link } from 'react-router-dom';
import type { User } from '../features/auth/service';

export function AccountBadge({ user, onClick }: { user: User; onClick?: () => void }) {
  const name = user.full_name.trim() || user.email;
  const initial = Array.from(name)[0]?.toLocaleUpperCase();
  return (
    <Link
      className="account-badge"
      to={user.role === 'admin' ? '/admin' : '/account'}
      aria-label={'Dashboard for ' + name}
      title={name}
      onClick={onClick}
    >
      {initial}
    </Link>
  );
}
