import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';
import { uploadDocument, resolveMimeType } from '../utils/upload';
import { extractText, analyzeDocument, aiAvailable } from '../services/documentParser';

const router = Router();
router.use(authenticate);

const CATEGORIES = [
  'ANNUAL_STATEMENT',
  'UTILITY_BILL',
  'CONTRACT',
  'INVOICE',
  'PROPERTY_TAX',
  'LOAN',
  'INSURANCE',
  'LETTER',
  'OTHER',
] as const;

const MetaSchema = z.object({
  propertyId: z.string().nullish(),
  category: z.enum(CATEGORIES).optional(),
  title: z.string().min(1).optional(),
  year: z.coerce.number().int().nullish(),
  documentDate: z.coerce.date().nullish(),
  note: z.string().nullish(),
});

function uploadPath(url: string): string {
  const dir = process.env.UPLOAD_DIR ?? './uploads';
  return path.join(dir, path.basename(url));
}

// GET /api/documents?propertyId=&category=&year=&q=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId, category, year, q } = req.query as Record<string, string | undefined>;
    const where: Record<string, unknown> = {};
    if (propertyId) where.propertyId = propertyId;
    if (category) where.category = category;
    if (year) where.year = Number(year);
    if (q) {
      where.OR = [
        { title: { contains: q } },
        { originalName: { contains: q } },
        { extractedText: { contains: q } },
        { summary: { contains: q } },
      ];
    }
    const documents = await prisma.document.findMany({
      where,
      include: { property: { select: { id: true, name: true } } },
      omit: { extractedText: true },
      orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
    });
    res.json(documents);
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/:id
router.get('/:id', async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: {
        property: { select: { id: true, name: true } },
        transactions: { select: { id: true, type: true, category: true, amount: true, date: true } },
      },
    });
    if (!document) {
      res.status(404).json({ error: 'Dokument nicht gefunden' });
      return;
    }
    res.json(document);
  } catch (err) {
    next(err);
  }
});

// POST /api/documents — Upload (multipart/form-data, Feld "document")
router.post('/', requireEditor, uploadDocument.single('document'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Keine Datei hochgeladen' });
      return;
    }
    const meta = MetaSchema.parse(req.body);
    const mimeType = resolveMimeType(req.file);
    // Lokale Textextraktion direkt beim Upload (kostenlos, für Suche)
    const extractedText = await extractText(req.file.path, mimeType);
    const document = await prisma.document.create({
      data: {
        propertyId: meta.propertyId || null,
        category: meta.category ?? 'OTHER',
        title: meta.title ?? req.file.originalname,
        originalName: req.file.originalname,
        url: `/uploads/${req.file.filename}`,
        mimeType,
        size: req.file.size,
        year: meta.year ?? null,
        documentDate: meta.documentDate ?? null,
        note: meta.note ?? null,
        extractedText: extractedText || null,
      },
    });
    res.status(201).json(document);
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/:id/parse — KI-Analyse via Claude API
router.post('/:id/parse', requireEditor, async (req, res, next) => {
  try {
    if (!aiAvailable()) {
      res.status(503).json({
        error: 'KI-Analyse nicht verfügbar — ANTHROPIC_API_KEY in der Backend-Umgebung setzen',
      });
      return;
    }
    const document = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!document) {
      res.status(404).json({ error: 'Dokument nicht gefunden' });
      return;
    }
    const filePath = uploadPath(document.url);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Datei nicht gefunden' });
      return;
    }
    await prisma.document.update({
      where: { id: document.id },
      data: { parseStatus: 'PENDING' },
    });
    try {
      const extracted = await analyzeDocument(filePath, document.mimeType);
      const updated = await prisma.document.update({
        where: { id: document.id },
        data: {
          parseStatus: 'DONE',
          extractedData: extracted as object,
          summary: extracted?.summary ?? null,
          // Metadaten übernehmen, wo noch nicht manuell gesetzt
          category: document.category === 'OTHER' && extracted?.category
            ? (extracted.category as never)
            : undefined,
          title:
            document.title === document.originalName && extracted?.title
              ? extracted.title
              : undefined,
          year: document.year ?? extracted?.year ?? undefined,
          documentDate:
            document.documentDate ??
            (extracted?.documentDate ? new Date(extracted.documentDate) : undefined),
        },
      });
      res.json(updated);
    } catch (parseErr) {
      console.error('KI-Analyse fehlgeschlagen:', parseErr);
      const failed = await prisma.document.update({
        where: { id: document.id },
        data: { parseStatus: 'FAILED' },
      });
      res.status(502).json({ error: 'KI-Analyse fehlgeschlagen', document: failed });
    }
  } catch (err) {
    next(err);
  }
});

// PUT /api/documents/:id — Metadaten bearbeiten
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const meta = MetaSchema.parse(req.body);
    const document = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        ...(meta.propertyId !== undefined ? { propertyId: meta.propertyId || null } : {}),
        ...(meta.category !== undefined ? { category: meta.category } : {}),
        ...(meta.title !== undefined ? { title: meta.title } : {}),
        ...(meta.year !== undefined ? { year: meta.year } : {}),
        ...(meta.documentDate !== undefined ? { documentDate: meta.documentDate } : {}),
        ...(meta.note !== undefined ? { note: meta.note } : {}),
      },
    });
    res.json(document);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/documents/:id — löscht auch die Datei
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!document) {
      res.status(404).json({ error: 'Dokument nicht gefunden' });
      return;
    }
    await prisma.document.delete({ where: { id: document.id } });
    const filePath = uploadPath(document.url);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
