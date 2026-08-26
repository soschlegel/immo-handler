import { useTranslation } from 'react-i18next';
import DocumentsPanel from '../components/DocumentsPanel';

export default function DocumentsPage() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('documents.title')}</h1>
      <DocumentsPanel />
    </div>
  );
}
