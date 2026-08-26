import fs from 'fs';
import Anthropic from '@anthropic-ai/sdk';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse') as (buffer: Buffer) => Promise<{ text: string }>;

export interface ExtractedData {
  category: string;
  title: string | null;
  year: number | null;
  documentDate: string | null;
  sender: string | null;
  totalAmount: number | null;
  resultAmount: number | null;
  apportionableCosts: number | null;
  nonApportionableCosts: number | null;
  keyFigures: { label: string; amount: number | null; date: string | null }[];
  taxNotes: string | null;
  summary: string;
}

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: [
        'ANNUAL_STATEMENT',
        'UTILITY_BILL',
        'CONTRACT',
        'INVOICE',
        'PROPERTY_TAX',
        'LOAN',
        'INSURANCE',
        'LETTER',
        'OTHER',
      ],
      description: 'Dokumentkategorie',
    },
    title: { type: ['string', 'null'], description: 'Kurzer sprechender Titel des Dokuments' },
    year: { type: ['integer', 'null'], description: 'Abrechnungs-/Bezugsjahr des Dokuments' },
    documentDate: {
      type: ['string', 'null'],
      description: 'Dokumentdatum im Format YYYY-MM-DD',
    },
    sender: { type: ['string', 'null'], description: 'Absender/Aussteller' },
    totalAmount: {
      type: ['number', 'null'],
      description: 'Gesamtbetrag / Rechnungssumme in Euro',
    },
    resultAmount: {
      type: ['number', 'null'],
      description:
        'Abrechnungsergebnis in Euro: positiv = Guthaben/Erstattung, negativ = Nachzahlung',
    },
    apportionableCosts: {
      type: ['number', 'null'],
      description: 'Auf Mieter umlegbare Kosten (Betriebskosten nach II. BV), eigener Anteil',
    },
    nonApportionableCosts: {
      type: ['number', 'null'],
      description: 'Nicht umlagefähige Kosten (z. B. Verwaltung, Reparaturen), eigener Anteil',
    },
    keyFigures: {
      type: 'array',
      description: 'Wichtige Einzelposten (z. B. Hausgeld, Rücklagenzuführung, Zinsen)',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          amount: { type: ['number', 'null'] },
          date: { type: ['string', 'null'] },
        },
        required: ['label', 'amount', 'date'],
        additionalProperties: false,
      },
    },
    taxNotes: {
      type: ['string', 'null'],
      description:
        'Hinweise für die Steuererklärung (z. B. haushaltsnahe Dienstleistungen §35a, Werbungskosten bei Vermietung)',
    },
    summary: { type: 'string', description: 'Zusammenfassung in 2-3 Sätzen auf Deutsch' },
  },
  required: [
    'category',
    'title',
    'year',
    'documentDate',
    'sender',
    'totalAmount',
    'resultAmount',
    'apportionableCosts',
    'nonApportionableCosts',
    'keyFigures',
    'taxNotes',
    'summary',
  ],
  additionalProperties: false,
} as const;

const PROMPT = `Du bist ein Assistent zur Verwaltung von Immobilien-Dokumenten (Jahresabrechnungen, Nebenkostenabrechnungen, Grundsteuerbescheide, Rechnungen, Verträge, Finanzierungsunterlagen).
Analysiere das angehängte Dokument und extrahiere die strukturierten Daten.
Beträge immer als Zahl in Euro (Dezimalpunkt). Wenn eine Information nicht vorhanden ist, verwende null.
Bei WEG-Jahresabrechnungen: verwende die Werte für "Ihr Anteil" (Einzelabrechnung), nicht die Gesamtwerte der WEG.`;

// Lokale Textextraktion (immer, kostenlos) — für Volltextsuche
export async function extractText(filePath: string, mimeType: string | null): Promise<string> {
  if (mimeType !== 'application/pdf') return '';
  try {
    const buffer = fs.readFileSync(filePath);
    const result = await pdfParse(buffer);
    return result.text.trim();
  } catch (err) {
    console.error('Textextraktion fehlgeschlagen:', err);
    return '';
  }
}

export function aiAvailable(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

// KI-Analyse via Claude API (optional, nur mit ANTHROPIC_API_KEY)
export async function analyzeDocument(
  filePath: string,
  mimeType: string | null,
): Promise<ExtractedData | null> {
  if (!aiAvailable()) return null;

  const client = new Anthropic();
  const data = fs.readFileSync(filePath).toString('base64');

  const fileBlock =
    mimeType === 'application/pdf'
      ? ({
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data },
        } as const)
      : ({
          type: 'image',
          source: {
            type: 'base64',
            media_type: (mimeType ?? 'image/jpeg') as 'image/jpeg',
            data,
          },
        } as const);

  const response = await client.messages.create({
    model: 'claude-opus-5',
    max_tokens: 4096,
    messages: [{ role: 'user', content: [fileBlock, { type: 'text', text: PROMPT }] }],
    output_config: {
      format: { type: 'json_schema', schema: EXTRACTION_SCHEMA as unknown as Record<string, unknown> },
    },
  } as Anthropic.MessageCreateParamsNonStreaming);

  if (response.stop_reason === 'refusal') {
    throw new Error('Analyse wurde vom Modell abgelehnt');
  }
  const text = response.content.find(
    (b): b is Anthropic.TextBlock => b.type === 'text',
  )?.text;
  if (!text) throw new Error('Keine Antwort vom Modell erhalten');
  return JSON.parse(text) as ExtractedData;
}
