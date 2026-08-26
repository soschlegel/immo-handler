import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { contractsApi } from '../api/resources';
import { Contract, CONTRACT_CATEGORY_LABELS, formatDate, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import PropertySelect from './PropertySelect';
import Spinner from './Spinner';

export default function ContractsPanel({ propertyId }: { propertyId?: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const [editing, setEditing] = useState<Partial<Contract> | null>(null);

  const { data: contracts, isLoading } = useQuery({
    queryKey: ['contracts', propertyId],
    queryFn: () => contractsApi.list({ propertyId }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['contracts'] });
  const save = useMutation({
    mutationFn: (data: Partial<Contract>) =>
      data.id ? contractsApi.update(data.id, data) : contractsApi.create(data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });
  const remove = useMutation({ mutationFn: contractsApi.remove, onSuccess: invalidate });

  if (isLoading) return <Spinner />;

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4">
          <button className="btn-primary" onClick={() => setEditing({ propertyId, category: 'OTHER' })}>
            <Plus size={16} /> {t('contracts.add')}
          </button>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
              <th className="p-3">{t('common.name')}</th>
              <th className="p-3">{t('documents.category')}</th>
              {!propertyId && <th className="p-3">{t('common.property')}</th>}
              <th className="p-3">{t('contracts.provider')}</th>
              <th className="p-3">{t('contracts.annualCost')}</th>
              <th className="p-3">{t('contracts.end')}</th>
              {canEdit && <th className="p-3" />}
            </tr>
          </thead>
          <tbody>
            {contracts?.length === 0 && (
              <tr>
                <td className="p-3 text-gray-400" colSpan={7}>
                  {t('common.noEntries')}
                </td>
              </tr>
            )}
            {contracts?.map((c) => (
              <tr key={c.id} className="border-b border-gray-50">
                <td className="p-3 font-medium">
                  {c.name}
                  {c.contractNumber && (
                    <span className="text-xs text-gray-400 ml-2">{c.contractNumber}</span>
                  )}
                </td>
                <td className="p-3">{CONTRACT_CATEGORY_LABELS[c.category]}</td>
                {!propertyId && <td className="p-3">{c.property?.name ?? '–'}</td>}
                <td className="p-3">{c.provider ?? '–'}</td>
                <td className="p-3">{formatEUR(c.annualCost)}</td>
                <td className="p-3">{formatDate(c.endDate)}</td>
                {canEdit && (
                  <td className="p-3 text-right whitespace-nowrap">
                    <button className="btn-secondary !p-1.5 mr-1" onClick={() => setEditing(c)}>
                      <Pencil size={14} />
                    </button>
                    <button
                      className="btn-danger !p-1.5"
                      onClick={() => confirm(t('common.confirmDelete')) && remove.mutate(c.id)}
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
        <Modal title={editing.id ? t('common.edit') : t('contracts.add')} onClose={() => setEditing(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(editing);
            }}
          >
            <div>
              <label className="label">{t('common.name')}</label>
              <input
                className="input"
                required
                value={editing.name ?? ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            {!propertyId && (
              <div>
                <label className="label">{t('common.property')}</label>
                <PropertySelect
                  value={editing.propertyId ?? ''}
                  onChange={(id) => setEditing({ ...editing, propertyId: id || null })}
                  allowEmpty
                  emptyLabel="—"
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('documents.category')}</label>
                <select
                  className="input"
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value as never })}
                >
                  {Object.entries(CONTRACT_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{t('contracts.provider')}</label>
                <input
                  className="input"
                  value={editing.provider ?? ''}
                  onChange={(e) => setEditing({ ...editing, provider: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('contracts.contractNumber')}</label>
                <input
                  className="input"
                  value={editing.contractNumber ?? ''}
                  onChange={(e) => setEditing({ ...editing, contractNumber: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('contracts.annualCost')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={editing.annualCost ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      annualCost: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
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
              <div>
                <label className="label">{t('contracts.end')}</label>
                <input
                  type="date"
                  className="input"
                  value={editing.endDate?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, endDate: e.target.value || null })}
                />
              </div>
            </div>
            <div>
              <label className="label">{t('contracts.cancellationPeriod')}</label>
              <input
                className="input"
                value={editing.cancellationPeriod ?? ''}
                onChange={(e) => setEditing({ ...editing, cancellationPeriod: e.target.value })}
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
