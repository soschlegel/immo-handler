import { useTranslation } from 'react-i18next';
import TicketsPanel from '../components/TicketsPanel';

export default function TicketsPage() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('tickets.title')}</h1>
      <TicketsPanel />
    </div>
  );
}
