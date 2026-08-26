import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate, requireEditor);

// GET /api/admin/export — vollständiger Daten-Export (JSON, ohne Nutzer und Dateien)
router.get('/export', async (_req, res, next) => {
  try {
    const [properties, tenancies, contracts, loans, taxes, tickets, transactions, documents] =
      await Promise.all([
        prisma.property.findMany(),
        prisma.tenancy.findMany(),
        prisma.contract.findMany(),
        prisma.loan.findMany(),
        prisma.propertyTax.findMany(),
        prisma.ticket.findMany(),
        prisma.transaction.findMany(),
        prisma.document.findMany(),
      ]);
    res.setHeader('Content-Disposition', 'attachment; filename="immo-handler-export.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      version: 1,
      properties,
      tenancies,
      contracts,
      loans,
      taxes,
      tickets,
      transactions,
      documents,
    });
  } catch (err) {
    next(err);
  }
});

const ImportSchema = z.object({
  version: z.number(),
  properties: z.array(z.record(z.unknown())),
  tenancies: z.array(z.record(z.unknown())).default([]),
  contracts: z.array(z.record(z.unknown())).default([]),
  loans: z.array(z.record(z.unknown())).default([]),
  taxes: z.array(z.record(z.unknown())).default([]),
  tickets: z.array(z.record(z.unknown())).default([]),
  transactions: z.array(z.record(z.unknown())).default([]),
  documents: z.array(z.record(z.unknown())).default([]),
});

// POST /api/admin/import — überschreibt alle Daten (außer Nutzer/Einstellungen)
router.post('/import', async (req, res, next) => {
  try {
    const data = ImportSchema.parse(req.body);
    await prisma.$transaction([
      prisma.transaction.deleteMany(),
      prisma.document.deleteMany(),
      prisma.ticket.deleteMany(),
      prisma.propertyTax.deleteMany(),
      prisma.loan.deleteMany(),
      prisma.contract.deleteMany(),
      prisma.tenancy.deleteMany(),
      prisma.property.deleteMany(),
    ]);
    // Reihenfolge wegen Fremdschlüsseln: Property → Rest → Transaction (referenziert Document)
    for (const p of data.properties) await prisma.property.create({ data: p as never });
    for (const t of data.tenancies) await prisma.tenancy.create({ data: t as never });
    for (const c of data.contracts) await prisma.contract.create({ data: c as never });
    for (const l of data.loans) await prisma.loan.create({ data: l as never });
    for (const t of data.taxes) await prisma.propertyTax.create({ data: t as never });
    for (const t of data.tickets) await prisma.ticket.create({ data: t as never });
    for (const d of data.documents) await prisma.document.create({ data: d as never });
    for (const t of data.transactions) await prisma.transaction.create({ data: t as never });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
