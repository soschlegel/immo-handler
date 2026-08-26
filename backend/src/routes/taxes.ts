import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const TaxSchema = z.object({
  propertyId: z.string().min(1),
  year: z.number().int(),
  annualAmount: z.number(),
  assessmentNumber: z.string().nullish(),
  notes: z.string().nullish(),
});

// GET /api/taxes?propertyId=&year=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId, year } = req.query as { propertyId?: string; year?: string };
    const taxes = await prisma.propertyTax.findMany({
      where: {
        ...(propertyId ? { propertyId } : {}),
        ...(year ? { year: Number(year) } : {}),
      },
      include: { property: { select: { id: true, name: true } } },
      orderBy: [{ year: 'desc' }],
    });
    res.json(taxes);
  } catch (err) {
    next(err);
  }
});

// POST /api/taxes
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = TaxSchema.parse(req.body);
    const existing = await prisma.propertyTax.findUnique({
      where: { propertyId_year: { propertyId: data.propertyId, year: data.year } },
    });
    if (existing) {
      res.status(409).json({ error: 'Für dieses Jahr existiert bereits ein Eintrag' });
      return;
    }
    const tax = await prisma.propertyTax.create({ data });
    res.status(201).json(tax);
  } catch (err) {
    next(err);
  }
});

// PUT /api/taxes/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = TaxSchema.partial().parse(req.body);
    const tax = await prisma.propertyTax.update({ where: { id: req.params.id }, data });
    res.json(tax);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/taxes/:id
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.propertyTax.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
