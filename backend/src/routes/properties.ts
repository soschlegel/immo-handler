import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const PropertySchema = z.object({
  name: z.string().min(1),
  street: z.string().nullish(),
  zip: z.string().nullish(),
  city: z.string().nullish(),
  usage: z.enum(['SELF_OCCUPIED', 'RENTED', 'MIXED']).optional(),
  unitNumber: z.string().nullish(),
  coOwnershipShare: z.string().nullish(),
  manager: z.string().nullish(),
  purchaseDate: z.coerce.date().nullish(),
  purchasePrice: z.number().nullish(),
  livingArea: z.number().nullish(),
  landArea: z.number().nullish(),
  yearBuilt: z.number().int().nullish(),
  notes: z.string().nullish(),
});

// GET /api/properties
router.get('/', async (_req, res, next) => {
  try {
    const properties = await prisma.property.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { tickets: true, documents: true, tenancies: true, loans: true, contracts: true },
        },
      },
    });
    res.json(properties);
  } catch (err) {
    next(err);
  }
});

// GET /api/properties/:id
router.get('/:id', async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: {
        _count: {
          select: {
            tickets: true,
            documents: true,
            tenancies: true,
            loans: true,
            contracts: true,
            taxes: true,
            transactions: true,
          },
        },
      },
    });
    if (!property) {
      res.status(404).json({ error: 'Immobilie nicht gefunden' });
      return;
    }
    res.json(property);
  } catch (err) {
    next(err);
  }
});

// POST /api/properties
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = PropertySchema.parse(req.body);
    const property = await prisma.property.create({ data });
    res.status(201).json(property);
  } catch (err) {
    next(err);
  }
});

// PUT /api/properties/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = PropertySchema.partial().parse(req.body);
    const property = await prisma.property.update({ where: { id: req.params.id }, data });
    res.json(property);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/properties/:id — kaskadiert zu Tickets, Mietverhältnissen, Finanzen etc.
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.property.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
