import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const TransactionSchema = z.object({
  propertyId: z.string().min(1),
  type: z.enum(['INCOME', 'EXPENSE']),
  category: z.string().min(1),
  amount: z.number(),
  date: z.coerce.date(),
  description: z.string().nullish(),
  taxRelevant: z.boolean().optional(),
  documentId: z.string().nullish(),
});

// GET /api/transactions?propertyId=&year=&type=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId, year, type } = req.query as {
      propertyId?: string;
      year?: string;
      type?: string;
    };
    const where: Record<string, unknown> = {};
    if (propertyId) where.propertyId = propertyId;
    if (type) where.type = type;
    if (year) {
      const y = Number(year);
      where.date = { gte: new Date(Date.UTC(y, 0, 1)), lt: new Date(Date.UTC(y + 1, 0, 1)) };
    }
    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        property: { select: { id: true, name: true } },
        document: { select: { id: true, title: true, url: true } },
      },
      orderBy: { date: 'desc' },
    });
    res.json(transactions);
  } catch (err) {
    next(err);
  }
});

// GET /api/transactions/summary?year=&propertyId= — Einnahmen/Ausgaben-Summen
router.get('/summary', async (req, res, next) => {
  try {
    const { propertyId, year } = req.query as { propertyId?: string; year?: string };
    const y = year ? Number(year) : new Date().getFullYear();
    const where = {
      ...(propertyId ? { propertyId } : {}),
      date: { gte: new Date(Date.UTC(y, 0, 1)), lt: new Date(Date.UTC(y + 1, 0, 1)) },
    };
    const transactions = await prisma.transaction.findMany({ where });
    let income = 0;
    let expense = 0;
    const byCategory: Record<string, number> = {};
    for (const t of transactions) {
      if (t.type === 'INCOME') income += t.amount;
      else expense += t.amount;
      const key = `${t.type}:${t.category}`;
      byCategory[key] = (byCategory[key] ?? 0) + t.amount;
    }
    res.json({ year: y, income, expense, balance: income - expense, byCategory });
  } catch (err) {
    next(err);
  }
});

// POST /api/transactions
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = TransactionSchema.parse(req.body);
    const transaction = await prisma.transaction.create({ data });
    res.status(201).json(transaction);
  } catch (err) {
    next(err);
  }
});

// PUT /api/transactions/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = TransactionSchema.partial().parse(req.body);
    const transaction = await prisma.transaction.update({ where: { id: req.params.id }, data });
    res.json(transaction);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/transactions/:id
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.transaction.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
