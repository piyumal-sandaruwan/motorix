import { request } from '../../api/client';

export interface LoginRequest {
  email: string;
  password: string;
}
export interface RegisterRequest extends LoginRequest {
  full_name: string;
}
export interface User {
  id: string;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
}
interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export const authService = {
  register: (body: RegisterRequest) =>
    request<TokenResponse>('/auth/register', { body }),
  login: (body: LoginRequest) =>
    request<TokenResponse>('/auth/login', { body }),
  current: (token: string) => request<User>('/auth/me', { token }),
};
