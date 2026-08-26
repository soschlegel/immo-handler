import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { loansApi } from '../api/resources';
import { Loan, formatDate, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import Spinner from './Spinner';

export default function LoansPanel({ propertyId }: { propertyId: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const [editing, setEditing] = useState<Partial<Loan> | null>(null);

  const { data: loans, isLoading } = useQuery({
    queryKey: ['loans', propertyId],
    queryFn: () => loansApi.list({ propertyId }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['loans'] });
  const save = useMutation({
    mutationFn: (data: Partial<Loan>) =>
      data.id ? loansApi.update(data.id, data) : loansApi.create(data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });
  const remove = useMutation({ mutationFn: loansApi.remove, onSuccess: invalidate });

  if (isLoading) return <Spinner />;

  const num = (v: string) => (v === '' ? null : Number(v));

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4">
          <button className="btn-primary" onClick={() => setEditing({ propertyId })}>
            <Plus size={16} /> {t('loans.add')}
          </button>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {loans?.length === 0 && <p className="text-sm text-gray-400">{t('common.noEntries')}</p>}
        {loans?.map((loan) => (
          <div key={loan.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-medium">{loan.lender}</div>
                {loan.loanNumber && <div className="text-xs text-gray-400">{loan.loanNumber}</div>}
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <button className="btn-secondary !p-1.5" onClick={() => setEditing(loan)}>
                    <Pencil size={14} />
                  </button>
                  <button
                    className="btn-danger !p-1.5"
                    onClick={() => confirm(t('common.confirmDelete')) && remove.mutate(loan.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-gray-500">{t('loans.originalAmount')}</dt>
              <dd>{formatEUR(loan.originalAmount)}</dd>
              <dt className="text-gray-500">{t('loans.remainingBalance')}</dt>
              <dd>{formatEUR(loan.remainingBalance)}</dd>
              <dt className="text-gray-500">{t('loans.interestRate')}</dt>
              <dd>{loan.interestRate != null ? `${loan.interestRate.toLocaleString('de-DE')} %` : '–'}</dd>
              <dt className="text-gray-500">{t('loans.monthlyRate')}</dt>
              <dd>{formatEUR(loan.monthlyRate)}</dd>
              <dt className="text-gray-500">{t('loans.fixedUntil')}</dt>
              <dd>{formatDate(loan.fixedUntil)}</dd>
            </dl>
          </div>
        ))}
      </div>

      {editing && (
        <Modal title={editing.id ? t('common.edit') : t('loans.add')} onClose={() => setEditing(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(editing);
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('loans.lender')}</label>
                <input
                  className="input"
                  required
                  value={editing.lender ?? ''}
                  onChange={(e) => setEditing({ ...editing, lender: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('loans.loanNumber')}</label>
                <input
                  className="input"
                  value={editing.loanNumber ?? ''}
                  onChange={(e) => setEditing({ ...editing, loanNumber: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('loans.originalAmount')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  required
                  value={editing.originalAmount ?? ''}
                  onChange={(e) => setEditing({ ...editing, originalAmount: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">{t('loans.remainingBalance')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={editing.remainingBalance ?? ''}
                  onChange={(e) => setEditing({ ...editing, remainingBalance: num(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">{t('loans.interestRate')} (%)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={editing.interestRate ?? ''}
                  onChange={(e) => setEditing({ ...editing, interestRate: num(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">{t('loans.monthlyRate')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={editing.monthlyRate ?? ''}
                  onChange={(e) => setEditing({ ...editing, monthlyRate: num(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">{t('loans.fixedUntil')}</label>
                <input
                  type="date"
                  className="input"
                  value={editing.fixedUntil?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, fixedUntil: e.target.value || null })}
                />
              </div>
              <div>
                <label className="label">{t('contracts.start')}</label>
                <input
                  type="date"
                  className="input"
                  value={editing.startDate?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, startDate: e.target.value || null })}
                />
              </div>
            </div>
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
