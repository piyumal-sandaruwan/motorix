import { create } from 'zustand';
import { ApiError, errorMessage, request } from '../../api/client';
import {
  authService,
  type LoginRequest,
  type RegisterRequest,
  type User,
} from './service';

const key = 'motorix.access_token';
const deadlineKey = 'motorix.expires_at';
let timer: number | undefined;
let revision = 0;

interface AuthState {
  user: User | null;
  checking: boolean;
  notice: string;
  authenticate: (
    data: LoginRequest | RegisterRequest,
    admin?: boolean,
  ) => Promise<void>;
  restore: () => Promise<void>;
  logout: (notice?: string) => void;
}

export async function authenticatedRequest<T>(
  path: string,
  options: { body?: object; method?: 'PUT' | 'PATCH' } = {},
) {
  const token = sessionStorage.getItem(key);
  try {
    if (!token) throw new ApiError('Session expired.', 401);
    return await request<T>(path, { ...options, token });
  } catch (error) {
    if (
      token === sessionStorage.getItem(key) &&
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      useAuth
        .getState()
        .logout(
          error.status === 401
            ? 'Your session expired. Please log in again.'
            : 'Access denied. Please sign in again.',
        );
    }
    throw error;
  }
}
function validUser(user: User, requiredRole?: 'admin' | 'customer') {
  if (!user.is_active || !['admin', 'customer'].includes(user.role))
    throw new ApiError('An active Motorix account is required.', 403);
  if (requiredRole && user.role !== requiredRole)
    throw new ApiError(
      requiredRole === 'admin'
        ? 'Please use an active administrator account.'
        : 'Customer registration requires a customer account.',
      403,
    );
  return user;
}

export const useAuth = create<AuthState>((set, get) => {
  function activate(user: User) {
    window.clearTimeout(timer);
    const deadline = sessionStorage.getItem(deadlineKey);
    if (deadline)
      timer = window.setTimeout(
        () => get().logout('Your session expired. Please log in again.'),
        Math.max(0, Number(deadline) - Date.now()),
      );
    set({ user, checking: false, notice: '' });
  }
  return {
    user: null,
    checking: !!sessionStorage.getItem(key),
    notice: '',
    logout: (notice = '') => {
      revision++;
      window.clearTimeout(timer);
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(deadlineKey);
      set({ user: null, checking: false, notice });
    },
    authenticate: async (data, admin) => {
      const id = ++revision;
      const result = await ('full_name' in data
        ? authService.register(data)
        : authService.login(data));
      if (id !== revision) return;
      const user = validUser(
        result.user,
        'full_name' in data ? 'customer' : admin ? 'admin' : undefined,
      );
      sessionStorage.setItem(key, result.access_token);
      sessionStorage.setItem(
        deadlineKey,
        String(Date.now() + result.expires_in * 1000),
      );
      activate(user);
    },
    restore: async () => {
      const token = sessionStorage.getItem(key);
      if (!token) return;
      const id = ++revision;
      set({ checking: true });
      try {
        const user = await authService.current(token);
        if (id === revision) activate(validUser(user));
      } catch (error) {
        if (id !== revision) return;
        if (error instanceof ApiError && [401, 403].includes(error.status)) {
          get().logout(
            error.status === 401
              ? 'Your session expired. Please log in again.'
              : error.message,
          );
        } else set({ checking: false, notice: errorMessage(error) });
      }
    },
  };
});
void useAuth.getState().restore();
