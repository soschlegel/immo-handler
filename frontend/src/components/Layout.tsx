import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Building2,
  Wrench,
  FileText,
  Euro,
  FileSignature,
  Users,
  Settings,
  User as UserIcon,
  LogOut,
  Languages,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

declare const __APP_VERSION__: string;

export default function Layout() {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();

  const navItems = [
    { to: '/dashboard', icon: LayoutDashboard, label: t('nav.dashboard') },
    { to: '/properties', icon: Building2, label: t('nav.properties') },
    { to: '/tickets', icon: Wrench, label: t('nav.tickets') },
    { to: '/documents', icon: FileText, label: t('nav.documents') },
    { to: '/finances', icon: Euro, label: t('nav.finances') },
    { to: '/contracts', icon: FileSignature, label: t('nav.contracts') },
  ];
  const adminItems = [
    { to: '/users', icon: Users, label: t('nav.users') },
    { to: '/admin', icon: Settings, label: t('nav.admin') },
  ];

  const toggleLang = () => {
    const next = i18n.language === 'de' ? 'en' : 'de';
    i18n.changeLanguage(next);
    localStorage.setItem('lang', next);
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'
    }`;

  return (
    <div className="min-h-screen flex bg-gray-50">
      <aside className="w-60 shrink-0 border-r border-gray-200 bg-white flex flex-col">
        <div className="px-4 py-5 border-b border-gray-100">
          <h1 className="text-lg font-bold text-indigo-700">🏘️ Immo-Handler</h1>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass}>
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
          {user?.role === 'EDITOR' && (
            <>
              <div className="pt-3 pb-1 px-3 text-xs font-semibold text-gray-400 uppercase">
                Admin
              </div>
              {adminItems.map((item) => (
                <NavLink key={item.to} to={item.to} className={linkClass}>
                  <item.icon size={18} />
                  {item.label}
                </NavLink>
              ))}
            </>
          )}
        </nav>
        <div className="p-3 border-t border-gray-100 space-y-1">
          <NavLink to="/profile" className={linkClass}>
            <UserIcon size={18} />
            <span className="truncate">{user?.name ?? user?.email}</span>
            <span
              className={`ml-auto text-[10px] px-1.5 py-0.5 rounded-full ${
                user?.role === 'EDITOR'
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              {user?.role}
            </span>
          </NavLink>
          <div className="flex items-center justify-between px-3">
            <button
              onClick={toggleLang}
              className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
            >
              <Languages size={14} />
              {i18n.language.toUpperCase()}
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1 text-xs text-gray-500 hover:text-red-600"
            >
              <LogOut size={14} />
              {t('nav.logout')}
            </button>
          </div>
          <div className="px-3 text-[10px] text-gray-300">v{__APP_VERSION__}</div>
        </div>
      </aside>
      <main className="flex-1 p-6 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
