import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Upload, Trash2, Sparkles, FileText, ExternalLink } from 'lucide-react';
import { documentsApi, uploadDocument, parseDocument, getSettings } from '../api/resources';
import { Doc, DOC_CATEGORY_LABELS, formatDate, formatEUR } from '../types';
import { useAuth } from '../contexts/AuthContext';
import Modal from './Modal';
import PropertySelect from './PropertySelect';
import Spinner from './Spinner';

export default function DocumentsPanel({ propertyId }: { propertyId?: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const canEdit = user?.role === 'EDITOR';
  const [showUpload, setShowUpload] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadMeta, setUploadMeta] = useState({ propertyId: propertyId ?? '', category: 'OTHER', title: '' });
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const aiAvailable = settings?.ai_parsing_available === 'true';

  const { data: documents, isLoading } = useQuery({
    queryKey: ['documents', propertyId, query, categoryFilter],
    queryFn: () =>
      documentsApi.list({
        propertyId,
        q: query || undefined,
        category: categoryFilter || undefined,
      }),
  });

  const { data: detailDoc } = useQuery({
    queryKey: ['document', detail],
    queryFn: () => documentsApi.get(detail!),
    enabled: !!detail,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['documents'] });
    if (detail) qc.invalidateQueries({ queryKey: ['document', detail] });
  };

  const uploadMutation = useMutation({
    mutationFn: () =>
      uploadDocument(file!, {
        propertyId: uploadMeta.propertyId || undefined,
        category: uploadMeta.category,
        title: uploadMeta.title || undefined,
      }),
    onSuccess: () => {
      invalidate();
      setShowUpload(false);
      setFile(null);
      setUploadMeta({ propertyId: propertyId ?? '', category: 'OTHER', title: '' });
    },
  });

  const parseMutation = useMutation({
    mutationFn: (id: string) => parseDocument(id),
    onSuccess: invalidate,
    onError: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: () => {
      setDetail(null);
      invalidate();
    },
  });

  if (isLoading) return <Spinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div className="flex gap-2 flex-1 min-w-64">
          <input
            className="input max-w-64"
            placeholder={t('common.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="input max-w-52"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">{t('common.all')}</option>
            {Object.entries(DOC_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {canEdit && (
          <button className="btn-primary" onClick={() => setShowUpload(true)}>
            <Upload size={16} /> {t('documents.upload')}
          </button>
        )}
      </div>

      <div className="grid gap-2">
        {documents?.length === 0 && <p className="text-sm text-gray-400">{t('common.noEntries')}</p>}
        {documents?.map((doc) => (
          <button
            key={doc.id}
            onClick={() => setDetail(doc.id)}
            className="card p-4 flex items-center gap-3 text-left hover:border-indigo-300"
          >
            <FileText size={20} className="text-indigo-500 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate">{doc.title}</div>
              <div className="text-xs text-gray-500 space-x-3">
                <span>{DOC_CATEGORY_LABELS[doc.category]}</span>
                {doc.year && <span>{doc.year}</span>}
                {!propertyId && doc.property && <span>🏠 {doc.property.name}</span>}
                <span>{formatDate(doc.createdAt)}</span>
              </div>
              {doc.summary && (
                <p className="text-xs text-gray-500 mt-1 line-clamp-2">{doc.summary}</p>
              )}
            </div>
            {doc.parseStatus === 'DONE' && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 shrink-0">
                KI ✓
              </span>
            )}
            {doc.parseStatus === 'FAILED' && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 shrink-0">
                KI ✗
              </span>
            )}
          </button>
        ))}
      </div>

      {showUpload && (
        <Modal title={t('documents.upload')} onClose={() => setShowUpload(false)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (file) uploadMutation.mutate();
            }}
          >
            <div>
              <label className="label">{t('documents.file')} (PDF/Bild, max. 20 MB)</label>
              <input
                type="file"
                accept="application/pdf,image/*"
                className="input"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            {!propertyId && (
              <div>
                <label className="label">{t('common.property')}</label>
                <PropertySelect
                  value={uploadMeta.propertyId}
                  onChange={(id) => setUploadMeta({ ...uploadMeta, propertyId: id })}
                  allowEmpty
                  emptyLabel="—"
                />
              </div>
            )}
            <div>
              <label className="label">{t('documents.category')}</label>
              <select
                className="input"
                value={uploadMeta.category}
                onChange={(e) => setUploadMeta({ ...uploadMeta, category: e.target.value })}
              >
                {Object.entries(DOC_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Titel (optional)</label>
              <input
                className="input"
                value={uploadMeta.title}
                onChange={(e) => setUploadMeta({ ...uploadMeta, title: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setShowUpload(false)}>
                {t('common.cancel')}
              </button>
              <button type="submit" className="btn-primary" disabled={!file || uploadMutation.isPending}>
                {uploadMutation.isPending ? t('common.loading') : t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {detail && detailDoc && (
        <Modal title={detailDoc.title} onClose={() => setDetail(null)}>
          <DocDetail
            doc={detailDoc}
            canEdit={canEdit}
            aiAvailable={aiAvailable}
            parsing={parseMutation.isPending}
            onParse={() => parseMutation.mutate(detailDoc.id)}
            onDelete={() =>
              confirm(t('common.confirmDelete')) && deleteMutation.mutate(detailDoc.id)
            }
          />
        </Modal>
      )}
    </div>
  );
}

function DocDetail({
  doc,
  canEdit,
  aiAvailable,
  parsing,
  onParse,
  onDelete,
}: {
  doc: Doc;
  canEdit: boolean;
  aiAvailable: boolean;
  parsing: boolean;
  onParse: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const d = doc.extractedData;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        <span className="text-gray-500">{t('documents.category')}</span>
        <span>{DOC_CATEGORY_LABELS[doc.category]}</span>
        <span className="text-gray-500">{t('common.property')}</span>
        <span>{doc.property?.name ?? '–'}</span>
        <span className="text-gray-500">{t('common.year')}</span>
        <span>{doc.year ?? '–'}</span>
        <span className="text-gray-500">Datum</span>
        <span>{formatDate(doc.documentDate)}</span>
        <span className="text-gray-500">{t('documents.file')}</span>
        <a
          href={doc.url}
          target="_blank"
          rel="noreferrer"
          className="text-indigo-600 hover:underline inline-flex items-center gap-1"
        >
          {doc.originalName} <ExternalLink size={12} />
        </a>
      </div>

      {doc.summary && (
        <div>
          <div className="font-medium mb-1">{t('documents.summary')}</div>
          <p className="text-gray-600">{doc.summary}</p>
        </div>
      )}

      {d && (
        <div>
          <div className="font-medium mb-1">{t('documents.extracted')}</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 bg-gray-50 rounded-lg p-3">
            {d.sender && (
              <>
                <span className="text-gray-500">{t('documents.sender')}</span>
                <span>{d.sender}</span>
              </>
            )}
            {d.totalAmount != null && (
              <>
                <span className="text-gray-500">{t('documents.totalAmount')}</span>
                <span>{formatEUR(d.totalAmount)}</span>
              </>
            )}
            {d.resultAmount != null && (
              <>
                <span className="text-gray-500">{t('documents.resultAmount')}</span>
                <span className={d.resultAmount >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                  {formatEUR(d.resultAmount)}
                </span>
              </>
            )}
            {d.apportionableCosts != null && (
              <>
                <span className="text-gray-500">{t('documents.apportionable')}</span>
                <span>{formatEUR(d.apportionableCosts)}</span>
              </>
            )}
            {d.nonApportionableCosts != null && (
              <>
                <span className="text-gray-500">{t('documents.nonApportionable')}</span>
                <span>{formatEUR(d.nonApportionableCosts)}</span>
              </>
            )}
          </div>
          {d.keyFigures && d.keyFigures.length > 0 && (
            <div className="mt-2">
              <div className="text-gray-500 mb-1">{t('documents.keyFigures')}</div>
              <table className="w-full text-xs">
                <tbody>
                  {d.keyFigures.map((f, i) => (
                    <tr key={i} className="border-t border-gray-100">
                      <td className="py-1">{f.label}</td>
                      <td className="py-1 text-right">{formatEUR(f.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {d.taxNotes && (
            <p className="mt-2 text-xs text-amber-700 bg-amber-50 rounded-lg p-2">
              💡 {d.taxNotes}
            </p>
          )}
        </div>
      )}

      {canEdit && (
        <div className="flex justify-between pt-2 border-t border-gray-100">
          <button
            className="btn-primary"
            disabled={!aiAvailable || parsing}
            title={!aiAvailable ? t('documents.parseUnavailable') : undefined}
            onClick={onParse}
          >
            <Sparkles size={16} />
            {parsing ? t('documents.parsing') : t('documents.parse')}
          </button>
          <button className="btn-danger" onClick={onDelete}>
            <Trash2 size={16} /> {t('common.delete')}
          </button>
        </div>
      )}
      {!aiAvailable && (
        <p className="text-xs text-gray-400">{t('documents.parseUnavailable')}</p>
      )}
    </div>
  );
}
