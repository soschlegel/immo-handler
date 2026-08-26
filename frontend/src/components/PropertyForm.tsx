import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Property, USAGE_LABELS } from '../types';

interface Props {
  initial: Partial<Property>;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (data: Partial<Property>) => void;
}

export default function PropertyForm({ initial, pending, onCancel, onSubmit }: Props) {
  const { t } = useTranslation();
  const [form, setForm] = useState<Partial<Property>>(initial);
  const set = (patch: Partial<Property>) => setForm({ ...form, ...patch });
  const num = (v: string) => (v === '' ? null : Number(v));

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
    >
      <div>
        <label className="label">{t('common.name')}</label>
        <input
          className="input"
          required
          value={form.name ?? ''}
          onChange={(e) => set({ name: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">{t('properties.usage')}</label>
          <select
            className="input"
            value={form.usage}
            onChange={(e) => set({ usage: e.target.value as never })}
          >
            {Object.entries(USAGE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t('properties.street')}</label>
          <input
            className="input"
            value={form.street ?? ''}
            onChange={(e) => set({ street: e.target.value })}
          />
        </div>
        <div>
          <label className="label">{t('properties.zip')}</label>
          <input className="input" value={form.zip ?? ''} onChange={(e) => set({ zip: e.target.value })} />
        </div>
        <div>
          <label className="label">{t('properties.city')}</label>
          <input
            className="input"
            value={form.city ?? ''}
            onChange={(e) => set({ city: e.target.value })}
          />
        </div>
        <div>
          <label className="label">{t('properties.livingArea')} (m²)</label>
          <input
            type="number"
            step="0.1"
            className="input"
            value={form.livingArea ?? ''}
            onChange={(e) => set({ livingArea: num(e.target.value) })}
          />
        </div>
        <div>
          <label className="label">{t('properties.yearBuilt')}</label>
          <input
            type="number"
            className="input"
            value={form.yearBuilt ?? ''}
            onChange={(e) => set({ yearBuilt: num(e.target.value) })}
          />
        </div>
        <div>
          <label className="label">{t('properties.purchaseDate')}</label>
          <input
            type="date"
            className="input"
            value={form.purchaseDate?.slice(0, 10) ?? ''}
            onChange={(e) => set({ purchaseDate: e.target.value || null })}
          />
        </div>
        <div>
          <label className="label">{t('properties.purchasePrice')} (€)</label>
          <input
            type="number"
            step="0.01"
            className="input"
            value={form.purchasePrice ?? ''}
            onChange={(e) => set({ purchasePrice: num(e.target.value) })}
          />
        </div>
        <div>
          <label className="label">{t('properties.unitNumber')}</label>
          <input
            className="input"
            value={form.unitNumber ?? ''}
            onChange={(e) => set({ unitNumber: e.target.value })}
          />
        </div>
        <div>
          <label className="label">{t('properties.coOwnershipShare')}</label>
          <input
            className="input"
            value={form.coOwnershipShare ?? ''}
            onChange={(e) => set({ coOwnershipShare: e.target.value })}
          />
        </div>
      </div>
      <div>
        <label className="label">{t('properties.manager')}</label>
        <input
          className="input"
          value={form.manager ?? ''}
          onChange={(e) => set({ manager: e.target.value })}
        />
      </div>
      <div>
        <label className="label">{t('common.notes')}</label>
        <textarea
          className="input"
          rows={2}
          value={form.notes ?? ''}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}
