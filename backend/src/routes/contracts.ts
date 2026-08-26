import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const ContractSchema = z.object({
  propertyId: z.string().nullish(),
  category: z
    .enum(['INSURANCE', 'MANAGEMENT', 'UTILITY', 'MAINTENANCE', 'TELECOM', 'OTHER'])
    .optional(),
  name: z.string().min(1),
  provider: z.string().nullish(),
  contractNumber: z.string().nullish(),
  startDate: z.coerce.date().nullish(),
  endDate: z.coerce.date().nullish(),
  cancellationPeriod: z.string().nullish(),
  annualCost: z.number().nullish(),
  notes: z.string().nullish(),
});

// GET /api/contracts?propertyId=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId } = req.query as { propertyId?: string };
    const contracts = await prisma.contract.findMany({
      where: propertyId ? { propertyId } : {},
      include: { property: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(contracts);
  } catch (err) {
    next(err);
  }
});

// GET /api/contracts/expiring?days=90 — Verträge, deren Ende innerhalb des Fensters liegt
router.get('/expiring', async (req, res, next) => {
  try {
    const days = Number(req.query.days ?? 90);
    const now = new Date();
    const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const contracts = await prisma.contract.findMany({
      where: { endDate: { gte: now, lte: until } },
      include: { property: { select: { id: true, name: true } } },
      orderBy: { endDate: 'asc' },
    });
    res.json(contracts);
  } catch (err) {
    next(err);
  }
});

// POST /api/contracts
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = ContractSchema.parse(req.body);
    const contract = await prisma.contract.create({ data });
    res.status(201).json(contract);
  } catch (err) {
    next(err);
  }
});

// PUT /api/contracts/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = ContractSchema.partial().parse(req.body);
    const contract = await prisma.contract.update({ where: { id: req.params.id }, data });
    res.json(contract);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/contracts/:id
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.contract.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
