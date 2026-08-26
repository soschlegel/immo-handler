import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const TenancySchema = z.object({
  propertyId: z.string().min(1),
  tenantName: z.string().min(1),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().nullish(),
  coldRent: z.number(),
  additionalCosts: z.number().nullish(),
  deposit: z.number().nullish(),
  notes: z.string().nullish(),
});

// GET /api/tenancies?propertyId=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId } = req.query as { propertyId?: string };
    const tenancies = await prisma.tenancy.findMany({
      where: propertyId ? { propertyId } : {},
      include: { property: { select: { id: true, name: true } } },
      orderBy: { startDate: 'desc' },
    });
    res.json(tenancies);
  } catch (err) {
    next(err);
  }
});

// POST /api/tenancies
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = TenancySchema.parse(req.body);
    const tenancy = await prisma.tenancy.create({ data });
    res.status(201).json(tenancy);
  } catch (err) {
    next(err);
  }
});

// PUT /api/tenancies/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = TenancySchema.partial().parse(req.body);
    const tenancy = await prisma.tenancy.update({ where: { id: req.params.id }, data });
    res.json(tenancy);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tenancies/:id
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.tenancy.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
