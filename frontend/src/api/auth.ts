import { api } from './client';
import type { User } from '../types';

interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
}

export async function register(
  email: string,
  password: string,
  name?: string,
): Promise<AuthResponse> {
  const { data } = await api.post('/auth/register', { email, password, name });
  return data;
}

export async function updateProfile(payload: {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<{ user: User }> {
  const { data } = await api.put('/auth/me', payload);
  return data;
}
