import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

interface TaxReportRow {
  propertyId: string;
  propertyName: string;
  type: string;
  category: string;
  date: string;
  amount: number;
  description: string;
}

async function buildTaxReport(year: number, propertyId?: string) {
  const dateFilter = {
    gte: new Date(Date.UTC(year, 0, 1)),
    lt: new Date(Date.UTC(year + 1, 0, 1)),
  };
  const transactions = await prisma.transaction.findMany({
    where: {
      taxRelevant: true,
      date: dateFilter,
      ...(propertyId ? { propertyId } : {}),
    },
    include: { property: { select: { id: true, name: true, usage: true } } },
    orderBy: [{ propertyId: 'asc' }, { date: 'asc' }],
  });
  const taxes = await prisma.propertyTax.findMany({
    where: { year, ...(propertyId ? { propertyId } : {}) },
    include: { property: { select: { id: true, name: true } } },
  });
  const documents = await prisma.document.findMany({
    where: { year, ...(propertyId ? { propertyId } : {}) },
    select: {
      id: true,
      title: true,
      category: true,
      summary: true,
      extractedData: true,
      property: { select: { id: true, name: true } },
    },
  });

  const rows: TaxReportRow[] = transactions.map((t) => ({
    propertyId: t.propertyId,
    propertyName: t.property.name,
    type: t.type,
    category: t.category,
    date: t.date.toISOString().slice(0, 10),
    amount: t.amount,
    description: t.description ?? '',
  }));
  for (const tax of taxes) {
    rows.push({
      propertyId: tax.propertyId,
      propertyName: tax.property.name,
      type: 'EXPENSE',
      category: 'Grundsteuer',
      date: `${year}-01-01`,
      amount: tax.annualAmount,
      description: tax.assessmentNumber ? `Aktenzeichen ${tax.assessmentNumber}` : '',
    });
  }

  const totals = { income: 0, expense: 0 };
  for (const r of rows) {
    if (r.type === 'INCOME') totals.income += r.amount;
    else totals.expense += r.amount;
  }

  return { year, rows, totals, documents };
}

// GET /api/reports/tax?year=2025&propertyId=
router.get('/tax', async (req, res, next) => {
  try {
    const year = Number(req.query.year ?? new Date().getFullYear() - 1);
    const propertyId = (req.query.propertyId as string) || undefined;
    res.json(await buildTaxReport(year, propertyId));
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/tax.csv?year=2025&propertyId= — CSV-Export für die Steuererklärung
router.get('/tax.csv', async (req, res, next) => {
  try {
    const year = Number(req.query.year ?? new Date().getFullYear() - 1);
    const propertyId = (req.query.propertyId as string) || undefined;
    const report = await buildTaxReport(year, propertyId);
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = ['Immobilie;Art;Kategorie;Datum;Betrag;Beschreibung'];
    for (const r of report.rows) {
      lines.push(
        [
          esc(r.propertyName),
          r.type === 'INCOME' ? 'Einnahme' : 'Ausgabe',
          esc(r.category),
          r.date,
          r.amount.toFixed(2).replace('.', ','),
          esc(r.description),
        ].join(';'),
      );
    }
    lines.push('');
    lines.push(`Summe Einnahmen;;;;${report.totals.income.toFixed(2).replace('.', ',')};`);
    lines.push(`Summe Ausgaben;;;;${report.totals.expense.toFixed(2).replace('.', ',')};`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="steuer-report-${year}.csv"`);
    // BOM für Excel
    res.send('﻿' + lines.join('\r\n'));
  } catch (err) {
    next(err);
  }
});

export default router;
