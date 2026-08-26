import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { ticketsApi } from '../api/resources';
import {
  Ticket,
  STATUS_LABELS,
  STATUS_COLORS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  formatDate,
} from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import PropertySelect from './PropertySelect';
import Spinner from './Spinner';

export default function TicketsPanel({ propertyId }: { propertyId?: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const [editing, setEditing] = useState<Partial<Ticket> | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const { data: tickets, isLoading } = useQuery({
    queryKey: ['tickets', propertyId, statusFilter],
    queryFn: () =>
      ticketsApi.list({ propertyId, status: statusFilter || undefined }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['tickets'] });
  const saveMutation = useMutation({
    mutationFn: (data: Partial<Ticket>) =>
      data.id ? ticketsApi.update(data.id, data) : ticketsApi.create(data),
    onSuccess: () => {
      invalidate();
      setEditing(null);
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => ticketsApi.remove(id),
    onSuccess: invalidate,
  });

  if (isLoading) return <Spinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <select
          className="input max-w-44"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">{t('common.all')}</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {canEdit && (
          <button
            className="btn-primary"
            onClick={() => setEditing({ propertyId, status: 'OPEN', priority: 'MEDIUM' })}
          >
            <Plus size={16} /> {t('tickets.add')}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {tickets?.length === 0 && <p className="text-sm text-gray-400">{t('common.noEntries')}</p>}
        {tickets?.map((ticket) => (
          <div key={ticket.id} className="card p-4 flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{ticket.title}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_COLORS[ticket.status]}`}>
                  {STATUS_LABELS[ticket.status]}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${PRIORITY_COLORS[ticket.priority]}`}
                >
                  {PRIORITY_LABELS[ticket.priority]}
                </span>
              </div>
              <div className="text-xs text-gray-500 mt-1 space-x-3">
                {!propertyId && ticket.property && <span>🏠 {ticket.property.name}</span>}
                {ticket.category && <span>{ticket.category}</span>}
                {ticket.dueDate && (
                  <span>
                    {t('tickets.dueDate')}: {formatDate(ticket.dueDate)}
                  </span>
                )}
              </div>
              {ticket.description && (
                <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{ticket.description}</p>
              )}
            </div>
            {canEdit && (
              <div className="flex gap-1 shrink-0">
                <button className="btn-secondary !p-2" onClick={() => setEditing(ticket)}>
                  <Pencil size={14} />
                </button>
                <button
                  className="btn-danger !p-2"
                  onClick={() => confirm(t('common.confirmDelete')) && deleteMutation.mutate(ticket.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {editing && (
        <Modal
          title={editing.id ? t('common.edit') : t('tickets.add')}
          onClose={() => setEditing(null)}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate(editing);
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
            <div>
              <label className="label">{t('common.name')}</label>
              <input
                className="input"
                required
                value={editing.title ?? ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <label className="label">{t('tickets.description')}</label>
              <textarea
                className="input"
                rows={3}
                value={editing.description ?? ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">{t('tickets.status')}</label>
                <select
                  className="input"
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as never })}
                >
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{t('tickets.priority')}</label>
                <select
                  className="input"
                  value={editing.priority}
                  onChange={(e) => setEditing({ ...editing, priority: e.target.value as never })}
                >
                  {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">{t('tickets.category')}</label>
                <input
                  className="input"
                  value={editing.category ?? ''}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                />
              </div>
              <div>
                <label className="label">{t('tickets.dueDate')}</label>
                <input
                  type="date"
                  className="input"
                  value={editing.dueDate?.slice(0, 10) ?? ''}
                  onChange={(e) => setEditing({ ...editing, dueDate: e.target.value || null })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-primary" disabled={saveMutation.isPending}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
