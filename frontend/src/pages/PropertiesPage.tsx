import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Building2, MapPin } from 'lucide-react';
import { propertiesApi } from '../api/resources';
import { Property, USAGE_LABELS } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import PropertyForm from '../components/PropertyForm';

export default function PropertiesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);

  const { data: properties, isLoading } = useQuery({
    queryKey: ['properties'],
    queryFn: () => propertiesApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<Property>) => propertiesApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['properties'] });
      setCreating(false);
    },
  });

  if (isLoading) return <Spinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">{t('properties.title')}</h1>
        {user?.role === 'EDITOR' && (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> {t('properties.add')}
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {properties?.map((p) => (
          <Link key={p.id} to={`/properties/${p.id}`} className="card p-5 hover:border-indigo-300">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                <Building2 size={22} />
              </div>
              <div className="min-w-0">
                <div className="font-semibold truncate">{p.name}</div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    p.usage === 'RENTED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : p.usage === 'MIXED'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {USAGE_LABELS[p.usage]}
                </span>
              </div>
            </div>
            {(p.street || p.city) && (
              <div className="flex items-center gap-1 text-sm text-gray-500 mt-3">
                <MapPin size={14} />
                {[p.street, [p.zip, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
              </div>
            )}
            <div className="flex gap-4 mt-3 text-xs text-gray-400">
              <span>{p._count?.tickets ?? 0} Tickets</span>
              <span>{p._count?.documents ?? 0} Dokumente</span>
              <span>{p._count?.contracts ?? 0} Verträge</span>
            </div>
          </Link>
        ))}
      </div>

      {creating && (
        <Modal title={t('properties.add')} onClose={() => setCreating(false)}>
          <PropertyForm
            initial={{ usage: 'SELF_OCCUPIED' }}
            pending={createMutation.isPending}
            onCancel={() => setCreating(false)}
            onSubmit={(data) => createMutation.mutate(data)}
          />
        </Modal>
      )}
    </div>
  );
}
