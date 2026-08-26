import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, Wrench, FileSignature, Euro } from 'lucide-react';
import {
  propertiesApi,
  ticketsApi,
  expiringContracts,
  financeSummary,
} from '../api/resources';
import { STATUS_LABELS, STATUS_COLORS, formatDate, formatEUR } from '../types';

export default function DashboardPage() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  const { data: properties } = useQuery({ queryKey: ['properties'], queryFn: () => propertiesApi.list() });
  const { data: openTickets } = useQuery({
    queryKey: ['tickets', undefined, 'OPEN'],
    queryFn: () => ticketsApi.list({ status: 'OPEN' }),
  });
  const { data: expiring } = useQuery({
    queryKey: ['contracts-expiring'],
    queryFn: () => expiringContracts(90),
  });
  const { data: summary } = useQuery({
    queryKey: ['finance-summary', undefined, year],
    queryFn: () => financeSummary(year),
  });

  const cards = [
    {
      to: '/properties',
      icon: Building2,
      label: t('dashboard.propertyCount'),
      value: properties?.length ?? '–',
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      to: '/tickets',
      icon: Wrench,
      label: t('dashboard.openTickets'),
      value: openTickets?.length ?? '–',
      color: 'text-orange-600 bg-orange-50',
    },
    {
      to: '/contracts',
      icon: FileSignature,
      label: t('dashboard.expiringContracts'),
      value: expiring?.length ?? '–',
      color: 'text-amber-600 bg-amber-50',
    },
    {
      to: '/finances',
      icon: Euro,
      label: t('dashboard.balance', { year }),
      value: summary ? formatEUR(summary.balance) : '–',
      color:
        summary && summary.balance < 0 ? 'text-red-600 bg-red-50' : 'text-emerald-600 bg-emerald-50',
    },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('dashboard.title')}</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {cards.map((card) => (
          <Link key={card.label} to={card.to} className="card p-4 hover:border-indigo-300">
            <div className={`inline-flex p-2 rounded-lg ${card.color} mb-2`}>
              <card.icon size={20} />
            </div>
            <div className="text-2xl font-bold">{card.value}</div>
            <div className="text-sm text-gray-500">{card.label}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="font-semibold mb-3">{t('dashboard.recentTickets')}</h2>
          <div className="space-y-2">
            {openTickets?.slice(0, 5).map((ticket) => (
              <Link key={ticket.id} to="/tickets" className="card p-3 flex items-center gap-3 hover:border-indigo-300">
                <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${STATUS_COLORS[ticket.status]}`}>
                  {STATUS_LABELS[ticket.status]}
                </span>
                <span className="flex-1 truncate text-sm">{ticket.title}</span>
                <span className="text-xs text-gray-400 shrink-0">{ticket.property?.name}</span>
              </Link>
            ))}
            {openTickets?.length === 0 && (
              <p className="text-sm text-gray-400">{t('common.noEntries')}</p>
            )}
          </div>
        </div>
        <div>
          <h2 className="font-semibold mb-3">{t('dashboard.expiringContracts')}</h2>
          <div className="space-y-2">
            {expiring?.map((c) => (
              <Link key={c.id} to="/contracts" className="card p-3 flex items-center gap-3 hover:border-indigo-300">
                <span className="flex-1 truncate text-sm">{c.name}</span>
                <span className="text-xs text-amber-600 shrink-0">{formatDate(c.endDate)}</span>
              </Link>
            ))}
            {expiring?.length === 0 && (
              <p className="text-sm text-gray-400">{t('dashboard.noExpiring')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
