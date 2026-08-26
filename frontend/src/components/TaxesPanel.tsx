import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { taxesApi } from '../api/resources';
import { PropertyTax, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import Spinner from './Spinner';

export default function TaxesPanel({ propertyId }: { propertyId: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const [editing, setEditing] = useState<Partial<PropertyTax> | null>(null);

  const { data: taxes, isLoading } = useQuery({
    queryKey: ['taxes', propertyId],
    queryFn: () => taxesApi.list({ propertyId }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['taxes'] });
  const save = useMutation({
    mutationFn: (data: Partial<PropertyTax>) =>
      data.id ? taxesApi.update(data.id, data) : taxesApi.create(data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });
  const remove = useMutation({ mutationFn: taxesApi.remove, onSuccess: invalidate });

  if (isLoading) return <Spinner />;

  return (
    <div>
      {canEdit && (
        <div className="flex justify-end mb-4">
          <button
            className="btn-primary"
            onClick={() => setEditing({ propertyId, year: new Date().getFullYear() })}
          >
            <Plus size={16} /> {t('taxes.add')}
          </button>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
              <th className="p-3">{t('common.year')}</th>
              <th className="p-3">{t('taxes.annualAmount')}</th>
              <th className="p-3">{t('taxes.assessmentNumber')}</th>
              {canEdit && <th className="p-3" />}
            </tr>
          </thead>
          <tbody>
            {taxes?.length === 0 && (
              <tr>
                <td className="p-3 text-gray-400" colSpan={4}>
                  {t('common.noEntries')}
                </td>
              </tr>
            )}
            {taxes?.map((tax) => (
              <tr key={tax.id} className="border-b border-gray-50">
                <td className="p-3 font-medium">{tax.year}</td>
                <td className="p-3">{formatEUR(tax.annualAmount)}</td>
                <td className="p-3">{tax.assessmentNumber ?? '–'}</td>
                {canEdit && (
                  <td className="p-3 text-right whitespace-nowrap">
                    <button className="btn-secondary !p-1.5 mr-1" onClick={() => setEditing(tax)}>
                      <Pencil size={14} />
                    </button>
                    <button
                      className="btn-danger !p-1.5"
                      onClick={() => confirm(t('common.confirmDelete')) && remove.mutate(tax.id)}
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
        <Modal title={editing.id ? t('common.edit') : t('taxes.add')} onClose={() => setEditing(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(editing);
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('common.year')}</label>
                <input
                  type="number"
                  className="input"
                  required
                  value={editing.year ?? ''}
                  onChange={(e) => setEditing({ ...editing, year: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">{t('taxes.annualAmount')} (€)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  required
                  value={editing.annualAmount ?? ''}
                  onChange={(e) => setEditing({ ...editing, annualAmount: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="label">{t('taxes.assessmentNumber')}</label>
              <input
                className="input"
                value={editing.assessmentNumber ?? ''}
                onChange={(e) => setEditing({ ...editing, assessmentNumber: e.target.value })}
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
