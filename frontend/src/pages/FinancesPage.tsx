import { useTranslation } from 'react-i18next';
import TransactionsPanel from '../components/TransactionsPanel';

export default function FinancesPage() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('finances.title')}</h1>
      <TransactionsPanel />
    </div>
  );
}
