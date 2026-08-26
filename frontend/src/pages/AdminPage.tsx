import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, Upload, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { getSettings, setSetting } from '../api/resources';

export default function AdminPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState('');

  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: getSettings });

  const registrationMutation = useMutation({
    mutationFn: (enabled: boolean) => setSetting('registration_enabled', String(enabled)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });

  const doExport = async () => {
    const { data } = await api.get('/admin/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'immo-handler-export.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const doImport = async (file: File) => {
    setImportMessage('');
    try {
      const text = await file.text();
      await api.post('/admin/import', JSON.parse(text));
      qc.invalidateQueries();
      setImportMessage('✓ Import erfolgreich');
    } catch {
      setImportMessage('✗ Import fehlgeschlagen');
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{t('admin.title')}</h1>
      <div className="space-y-4 max-w-xl">
        <div className="card p-5 flex items-center gap-3">
          <Sparkles
            size={20}
            className={settings?.ai_parsing_available === 'true' ? 'text-emerald-500' : 'text-gray-300'}
          />
          <span className="text-sm">
            {settings?.ai_parsing_available === 'true'
              ? t('admin.aiAvailable')
              : t('admin.aiUnavailable')}
          </span>
        </div>

        <div className="card p-5">
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={settings?.registration_enabled !== 'false'}
              onChange={(e) => registrationMutation.mutate(e.target.checked)}
            />
            {t('admin.registration')}
          </label>
        </div>

        <div className="card p-5 space-y-3">
          <button className="btn-secondary" onClick={doExport}>
            <Download size={16} /> {t('admin.export')}
          </button>
          <div>
            <button className="btn-secondary" onClick={() => fileInput.current?.click()}>
              <Upload size={16} /> {t('admin.import')}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && confirm(t('admin.importWarning'))) doImport(f);
                e.target.value = '';
              }}
            />
            <p className="text-xs text-amber-600 mt-2">{t('admin.importWarning')}</p>
            {importMessage && <p className="text-sm mt-1">{importMessage}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
