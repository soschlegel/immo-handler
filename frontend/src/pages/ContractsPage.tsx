import { useTranslation } from 'react-i18next';
import ContractsPanel from '../components/ContractsPanel';

export default function ContractsPage() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('contracts.title')}</h1>
      <ContractsPanel />
    </div>
  );
}
