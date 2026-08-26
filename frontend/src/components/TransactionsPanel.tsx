import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2, Download } from 'lucide-react';
import { transactionsApi, financeSummary } from '../api/resources';
import { Transaction, formatDate, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import PropertySelect from './PropertySelect';
import Spinner from './Spinner';

export default function TransactionsPanel({ propertyId }: { propertyId?: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [editing, setEditing] = useState<Partial<Transaction> | null>(null);

  const { data: transactions, isLoading } = useQuery({
    queryKey: ['transactions', propertyId, year],
    queryFn: () => transactionsApi.list({ propertyId, year }),
  });
  const { data: summary } = useQuery({
    queryKey: ['finance-summary', propertyId, year],
    queryFn: () => financeSummary(year, propertyId),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['transactions'] });
    qc.invalidateQueries({ queryKey: ['finance-summary'] });
  };
  const save = useMutation({
    mutationFn: (data: Partial<Transaction>) =>
      data.id ? transactionsApi.update(data.id, data) : transactionsApi.create(data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });
  const remove = useMutation({ mutationFn: transactionsApi.remove, onSuccess: invalidate });

  const downloadCsv = async () => {
    const token = localStorage.getItem('accessToken');
    const params = new URLSearchParams({ year: String(year) });
    if (propertyId) params.set('propertyId', propertyId);
    const res = await fetch(`/api/reports/tax.csv?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `steuer-report-${year}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (isLoading) return <Spinner />;

  const years = Array.from({ length: 8 }, (_, i) => currentYear + 1 - i);

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <select className="input max-w-32" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={downloadCsv}>
            <Download size={16} /> {t('finances.taxExport')}
          </button>
          {canEdit && (
            <button
              className="btn-primary"
              onClick={() =>
                setEditing({
                  propertyId,
                  type: 'EXPENSE',
                  taxRelevant: true,
                  date: new Date().toISOString(),
                })
              }
            >
              <Plus size={16} /> {t('finances.add')}
            </button>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="card p-4">
            <div className="text-xs text-gray-500">{t('dashboard.income')}</div>
            <div className="text-lg font-semibold text-emerald-600">{formatEUR(summary.income)}</div>
          </div>
          <div className="card p-4">
            <div className="text-xs text-gray-500">{t('dashboard.expense')}</div>
            <div className="text-lg font-semibold text-red-600">{formatEUR(summary.expense)}</div>
          </div>
          <div className="card p-4">
            <div className="text-xs text-gray-500">{t('finances.balance')}</div>
            <div
              className={`text-lg font-semibold ${summary.balance >= 0 ? 'text-emerald-600' : 'text-red-600'}`}
            >
              {formatEUR(summary.balance)}
            </div>
          </div>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
              <th className="p-3">{t('finances.date')}</th>
              <th className="p-3">{t('finances.type')}</th>
              <th className="p-3">{t('finances.category')}</th>
              {!propertyId && <th className="p-3">{t('common.property')}</th>}
              <th className="p-3 text-right">{t('finances.amount')}</th>
              <th className="p-3">{t('tickets.description')}</th>
              {canEdit && <th className="p-3" />}
            </tr>
          </thead>
          <tbody>
            {transactions?.length === 0 && (
              <tr>
                <td className="p-3 text-gray-400" colSpan={7}>
                  {t('common.noEntries')}
                </td>
              </tr>
            )}
            {transactions?.map((tx) => (
              <tr key={tx.id} className="border-b border-gray-50">
                <td className="p-3 whitespace-nowrap">{formatDate(tx.date)}</td>
                <td className="p-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      tx.type === 'INCOME'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {tx.type === 'INCOME' ? t('finances.income') : t('finances.expense')}
                  </span>
                </td>
                <td className="p-3">{tx.category}</td>
                {!propertyId && <td className="p-3">{tx.property?.name}</td>}
                <td
                  className={`p-3 text-right font-medium whitespace-nowrap ${
                    tx.type === 'INCOME' ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {tx.type === 'INCOME' ? '+' : '−'}
                  {formatEUR(tx.amount)}
                </td>
                <td className="p-3 text-gray-500">{tx.description ?? ''}</td>
                {canEdit && (
                  <td className="p-3 text-right whitespace-nowrap">
                    <button className="btn-secondary !p-1.5 mr-1" onClick={() => setEditing(tx)}>
                      <Pencil size={14} />
                    </button>
                    <button
                      className="btn-danger !p-1.5"
                      onClick={() => confirm(t('common.confirmDelete')) && remove.mutate(tx.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal title={editing.id ? t('common.edit') : t('finances.add')} onClose={() => setEditing(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(editing);
            }}
          >
            {!propertyId && (
              <div>
                <label className="label">{t('common.property')}</label>
                <PropertySelect
                  value={editing.propertyId ?? ''}
                  onChange={(id) => setEditing({ ...editing, propertyId: id })}
                  allowEmpty={!editing.propertyId}
                  emptyLabel="—"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('finances.type')}</label>
                <select
                  className="input"
                  value={editing.type}
                  onChange={(e) => setEditing({ ...editing, type: e.target.value as never })}
                >
                  <option value="INCOME">{t('finances.income')}</option>
                  <option value="EXPENSE">{t('finances.expense')}</option>
                </select>
              </div>
              <div>
                <label className="label">{t('finances.date')}</label>
                <input
                  type="date"
                  className="input"
                  required
                  value={editing.date?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('finances.category')}</label>
                <input
                  className="input"
                  required
                  placeholder="z. B. Miete, Hausgeld, Zinsen"
                  value={editing.category ?? ''}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('finances.amount')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  required
                  value={editing.amount ?? ''}
                  onChange={(e) => setEditing({ ...editing, amount: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="label">{t('tickets.description')}</label>
              <input
                className="input"
                value={editing.description ?? ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editing.taxRelevant ?? true}
                onChange={(e) => setEditing({ ...editing, taxRelevant: e.target.checked })}
              />
              {t('finances.taxRelevant')}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-primary" disabled={save.isPending}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
