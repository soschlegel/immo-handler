import { api } from './client';
import type {
  Contract,
  Doc,
  FinanceSummary,
  Loan,
  Property,
  PropertyTax,
  Tenancy,
  Ticket,
  Transaction,
  User,
} from '../types';

function crud<T>(path: string) {
  return {
    list: async (params?: Record<string, string | number | undefined>): Promise<T[]> =>
      (await api.get(path, { params })).data,
    get: async (id: string): Promise<T> => (await api.get(`${path}/${id}`)).data,
    create: async (payload: Partial<T>): Promise<T> => (await api.post(path, payload)).data,
    update: async (id: string, payload: Partial<T>): Promise<T> =>
      (await api.put(`${path}/${id}`, payload)).data,
    remove: async (id: string): Promise<void> => {
      await api.delete(`${path}/${id}`);
    },
  };
}

export const propertiesApi = crud<Property>('/properties');
export const ticketsApi = crud<Ticket>('/tickets');
export const tenanciesApi = crud<Tenancy>('/tenancies');
export const contractsApi = crud<Contract>('/contracts');
export const loansApi = crud<Loan>('/loans');
export const taxesApi = crud<PropertyTax>('/taxes');
export const transactionsApi = crud<Transaction>('/transactions');
export const documentsApi = crud<Doc>('/documents');

export async function expiringContracts(days = 90): Promise<Contract[]> {
  return (await api.get('/contracts/expiring', { params: { days } })).data;
}

export async function financeSummary(
  year?: number,
  propertyId?: string,
): Promise<FinanceSummary> {
  return (await api.get('/transactions/summary', { params: { year, propertyId } })).data;
}

export async function uploadDocument(
  file: File,
  meta: { propertyId?: string; category?: string; title?: string; year?: number },
): Promise<Doc> {
  const form = new FormData();
  form.append('document', file);
  if (meta.propertyId) form.append('propertyId', meta.propertyId);
  if (meta.category) form.append('category', meta.category);
  if (meta.title) form.append('title', meta.title);
  if (meta.year) form.append('year', String(meta.year));
  const { data } = await api.post('/documents', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function parseDocument(id: string): Promise<Doc> {
  return (await api.post(`/documents/${id}/parse`)).data;
}

export async function getSettings(): Promise<Record<string, string>> {
  return (await api.get('/settings')).data;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await api.put('/settings', { key, value });
}

export const usersApi = {
  list: async (): Promise<User[]> => (await api.get('/users')).data,
  create: async (payload: {
    email: string;
    password: string;
    name?: string;
    role?: string;
  }): Promise<User> => (await api.post('/users', payload)).data,
  setRole: async (id: string, role: string): Promise<User> =>
    (await api.put(`/users/${id}/role`, { role })).data,
  setPassword: async (id: string, password: string): Promise<void> => {
    await api.put(`/users/${id}/password`, { password });
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/users/${id}`);
  },
};
