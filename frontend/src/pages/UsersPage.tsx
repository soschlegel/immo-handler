import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, KeyRound, Trash2 } from 'lucide-react';
import { usersApi } from '../api/resources';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';

export default function UsersPage() {
  const { t } = useTranslation();
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'EDITOR' });
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const { data: users, isLoading } = useQuery({ queryKey: ['users'], queryFn: usersApi.list });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['users'] });

  const createMutation = useMutation({
    mutationFn: () => usersApi.create(form),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      setForm({ email: '', password: '', name: '', role: 'EDITOR' });
    },
  });
  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) => usersApi.setRole(id, role),
    onSuccess: invalidate,
  });
  const passwordMutation = useMutation({
    mutationFn: () => usersApi.setPassword(resetFor!, newPassword),
    onSuccess: () => {
      setResetFor(null);
      setNewPassword('');
    },
  });
  const deleteMutation = useMutation({ mutationFn: usersApi.remove, onSuccess: invalidate });

  if (isLoading) return <Spinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">{t('users.title')}</h1>
        <button className="btn-primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> {t('users.add')}
        </button>
      </div>

      <div className="card overflow-x-auto max-w-3xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
              <th className="p-3">{t('login.email')}</th>
              <th className="p-3">{t('common.name')}</th>
              <th className="p-3">{t('users.role')}</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.id} className="border-b border-gray-50">
                <td className="p-3 font-medium">{u.email}</td>
                <td className="p-3">{u.name ?? '–'}</td>
                <td className="p-3">
                  <select
                    className="input !w-auto !py-1"
                    value={u.role}
                    disabled={u.id === me?.id}
                    onChange={(e) => roleMutation.mutate({ id: u.id, role: e.target.value })}
                  >
                    <option value="EDITOR">EDITOR</option>
                    <option value="VIEWER">VIEWER</option>
                  </select>
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  <button
                    className="btn-secondary !p-1.5 mr-1"
                    title={t('users.resetPassword')}
                    onClick={() => setResetFor(u.id)}
                  >
                    <KeyRound size={14} />
                  </button>
                  {u.id !== me?.id && (
                    <button
                      className="btn-danger !p-1.5"
                      onClick={() => confirm(t('common.confirmDelete')) && deleteMutation.mutate(u.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creating && (
        <Modal title={t('users.add')} onClose={() => setCreating(false)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div>
              <label className="label">{t('login.email')}</label>
              <input
                type="email"
                className="input"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="label">{t('common.name')}</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('login.password')}</label>
                <input
                  type="password"
                  className="input"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('users.role')}</label>
                <select
                  className="input"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="EDITOR">EDITOR</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setCreating(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-primary" disabled={createMutation.isPending}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {resetFor && (
        <Modal title={t('users.resetPassword')} onClose={() => setResetFor(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              passwordMutation.mutate();
            }}
          >
            <div>
              <label className="label">{t('users.newPassword')}</label>
              <input
                type="password"
                className="input"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setResetFor(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-primary" disabled={passwordMutation.isPending}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
