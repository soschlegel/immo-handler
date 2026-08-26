import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { tenanciesApi } from '../api/resources';
import { Tenancy, formatDate, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import Spinner from './Spinner';

export default function TenanciesPanel({ propertyId }: { propertyId: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const [editing, setEditing] = useState<Partial<Tenancy> | null>(null);

  const { data: tenancies, isLoading } = useQuery({
    queryKey: ['tenancies', propertyId],
    queryFn: () => tenanciesApi.list({ propertyId }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['tenancies'] });
  const save = useMutation({
    mutationFn: (data: Partial<Tenancy>) =>
      data.id ? tenanciesApi.update(data.id, data) : tenanciesApi.create(data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });
  const remove = useMutation({ mutationFn: tenanciesApi.remove, onSuccess: invalidate });

  if (isLoading) return <Spinner />;

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4">
          <button className="btn-primary" onClick={() => setEditing({ propertyId })}>
            <Plus size={16} /> {t('tenancies.add')}
          </button>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
              <th className="p-3">{t('tenancies.tenant')}</th>
              <th className="p-3">{t('tenancies.start')}</th>
              <th className="p-3">{t('tenancies.end')}</th>
              <th className="p-3">{t('tenancies.coldRent')}</th>
              <th className="p-3">{t('tenancies.additionalCosts')}</th>
              <th className="p-3">{t('tenancies.deposit')}</th>
              {canEdit && <th className="p-3" />}
            </tr>
          </thead>
          <tbody>
            {tenancies?.length === 0 && (
              <tr>
                <td className="p-3 text-gray-400" colSpan={7}>
                  {t('common.noEntries')}
                </td>
              </tr>
            )}
            {tenancies?.map((tn) => (
              <tr key={tn.id} className="border-b border-gray-50">
                <td className="p-3 font-medium">{tn.tenantName}</td>
                <td className="p-3">{formatDate(tn.startDate)}</td>
                <td className="p-3">{formatDate(tn.endDate)}</td>
                <td className="p-3">{formatEUR(tn.coldRent)}</td>
                <td className="p-3">{formatEUR(tn.additionalCosts)}</td>
                <td className="p-3">{formatEUR(tn.deposit)}</td>
                {canEdit && (
                  <td className="p-3 text-right whitespace-nowrap">
                    <button className="btn-secondary !p-1.5 mr-1" onClick={() => setEditing(tn)}>
                      <Pencil size={14} />
                    </button>
                    <button
                      className="btn-danger !p-1.5"
                      onClick={() => confirm(t('common.confirmDelete')) && remove.mutate(tn.id)}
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
        <Modal title={editing.id ? t('common.edit') : t('tenancies.add')} onClose={() => setEditing(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(editing);
            }}
          >
            <div>
              <label className="label">{t('tenancies.tenant')}</label>
              <input
                className="input"
                required
                value={editing.tenantName ?? ''}
                onChange={(e) => setEditing({ ...editing, tenantName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('tenancies.start')}</label>
                <input
                  type="date"
                  className="input"
                  required
                  value={editing.startDate?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, startDate: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('tenancies.end')}</label>
                <input
                  type="date"
                  className="input"
                  value={editing.endDate?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, endDate: e.target.value || null })}
                />
              </div>
              <div>
                <label className="label">{t('tenancies.coldRent')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  required
                  value={editing.coldRent ?? ''}
                  onChange={(e) => setEditing({ ...editing, coldRent: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">{t('tenancies.additionalCosts')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={editing.additionalCosts ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      additionalCosts: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <label className="label">{t('tenancies.deposit')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={editing.deposit ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      deposit: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
            <div>
              <label className="label">{t('common.notes')}</label>
              <textarea
                className="input"
                rows={2}
                value={editing.notes ?? ''}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              />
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
