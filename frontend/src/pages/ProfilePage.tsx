import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateProfile } from '../api/auth';
import { useAuth } from '../contexts/AuthContext';

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    try {
      const res = await updateProfile({
        name,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      });
      updateUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setMessage(t('profile.saved'));
    } catch {
      setMessage(t('common.error'));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('profile.title')}</h1>
      <form className="card p-5 max-w-md space-y-4" onSubmit={submit}>
        <div>
          <label className="label">{t('login.email')}</label>
          <input className="input bg-gray-50" disabled value={user?.email ?? ''} />
        </div>
        <div>
          <label className="label">{t('common.name')}</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label">{t('profile.currentPassword')}</label>
          <input
            type="password"
            className="input"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="label">{t('profile.newPassword')}</label>
          <input
            type="password"
            className="input"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        {message && <p className="text-sm text-emerald-600">{message}</p>}
        <button type="submit" className="btn-primary">
          {t('common.save')}
        </button>
      </form>
    </div>
  );
}
