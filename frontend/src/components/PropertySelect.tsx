import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { propertiesApi } from '../api/resources';

interface Props {
  value: string;
  onChange: (id: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
}

export default function PropertySelect({ value, onChange, allowEmpty, emptyLabel }: Props) {
  const { t } = useTranslation();
  const { data: properties } = useQuery({ queryKey: ['properties'], queryFn: () => propertiesApi.list() });
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {allowEmpty && <option value="">{emptyLabel ?? t('common.allProperties')}</option>}
      {properties?.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}
