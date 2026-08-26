import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Pencil, Trash2, ArrowLeft } from 'lucide-react';
import { propertiesApi } from '../api/resources';
import { Property, USAGE_LABELS, formatDate, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import PropertyForm from '../components/PropertyForm';
import DocumentsPanel from '../components/DocumentsPanel';
import TicketsPanel from '../components/TicketsPanel';
import ContractsPanel from '../components/ContractsPanel';
import TenanciesPanel from '../components/TenanciesPanel';
import LoansPanel from '../components/LoansPanel';
import TaxesPanel from '../components/TaxesPanel';
import TransactionsPanel from '../components/TransactionsPanel';

type Tab =
  | 'overview'
  | 'documents'
  | 'tickets'
  | 'contracts'
  | 'tenancies'
  | 'loans'
  | 'taxes'
  | 'finances';

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);

  const { data: property, isLoading } = useQuery({
    queryKey: ['property', id],
    queryFn: () => propertiesApi.get(id!),
    enabled: !!id,
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<Property>) => propertiesApi.update(id!, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['property', id] });
      qc.invalidateQueries({ queryKey: ['properties'] });
      setEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => propertiesApi.remove(id!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['properties'] });
      navigate('/properties');
    },
  });

  if (isLoading || !property) return <Spinner />;

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: t('tabs.overview') },
    { key: 'documents', label: t('tabs.documents') },
    { key: 'tickets', label: t('tabs.tickets') },
    { key: 'contracts', label: t('tabs.contracts') },
    { key: 'tenancies', label: t('tabs.tenancies') },
    { key: 'loans', label: t('tabs.loans') },
    { key: 'taxes', label: t('tabs.taxes') },
    { key: 'finances', label: t('tabs.finances') },
  ];

  return (
    <div>
      <button
        onClick={() => navigate('/properties')}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-3"
      >
        <ArrowLeft size={16} /> {t('properties.title')}
      </button>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">{property.name}</h1>
          <div className="text-sm text-gray-500 mt-1">
            {[property.street, [property.zip, property.city].filter(Boolean).join(' ')]
              .filter(Boolean)
              .join(', ')}
            {' · '}
            {USAGE_LABELS[property.usage]}
          </div>
        </div>
        {user?.role === 'EDITOR' && (
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={() => setEditing(true)}>
              <Pencil size={16} /> {t('common.edit')}
            </button>
            <button
              className="btn-danger"
              onClick={() => confirm(t('common.confirmDelete')) && deleteMutation.mutate()}
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-1 border-b border-gray-200 mb-5 overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`px-3 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${
              tab === item.key
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="card p-5 max-w-2xl">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <dt className="text-gray-500">{t('properties.usage')}</dt>
            <dd>{USAGE_LABELS[property.usage]}</dd>
            <dt className="text-gray-500">{t('properties.livingArea')}</dt>
            <dd>{property.livingArea ? `${property.livingArea} m²` : '–'}</dd>
            <dt className="text-gray-500">{t('properties.yearBuilt')}</dt>
            <dd>{property.yearBuilt ?? '–'}</dd>
            <dt className="text-gray-500">{t('properties.purchaseDate')}</dt>
            <dd>{formatDate(property.purchaseDate)}</dd>
            <dt className="text-gray-500">{t('properties.purchasePrice')}</dt>
            <dd>{formatEUR(property.purchasePrice)}</dd>
            <dt className="text-gray-500">{t('properties.unitNumber')}</dt>
            <dd>{property.unitNumber ?? '–'}</dd>
            <dt className="text-gray-500">{t('properties.coOwnershipShare')}</dt>
            <dd>{property.coOwnershipShare ?? '–'}</dd>
            <dt className="text-gray-500">{t('properties.manager')}</dt>
            <dd>{property.manager ?? '–'}</dd>
          </dl>
          {property.notes && (
            <p className="mt-4 text-sm text-gray-600 whitespace-pre-wrap border-t border-gray-100 pt-3">
              {property.notes}
            </p>
          )}
        </div>
      )}
      {tab === 'documents' && <DocumentsPanel propertyId={property.id} />}
      {tab === 'tickets' && <TicketsPanel propertyId={property.id} />}
      {tab === 'contracts' && <ContractsPanel propertyId={property.id} />}
      {tab === 'tenancies' && <TenanciesPanel propertyId={property.id} />}
      {tab === 'loans' && <LoansPanel propertyId={property.id} />}
      {tab === 'taxes' && <TaxesPanel propertyId={property.id} />}
      {tab === 'finances' && <TransactionsPanel propertyId={property.id} />}

      {editing && (
        <Modal title={t('common.edit')} onClose={() => setEditing(false)}>
          <PropertyForm
            initial={property}
            pending={updateMutation.isPending}
            onCancel={() => setEditing(false)}
            onSubmit={(data) => updateMutation.mutate(data)}
          />
        </Modal>
      )}
    </div>
  );
}
