import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const LoanSchema = z.object({
  propertyId: z.string().min(1),
  lender: z.string().min(1),
  loanNumber: z.string().nullish(),
  originalAmount: z.number(),
  interestRate: z.number().nullish(),
  fixedUntil: z.coerce.date().nullish(),
  monthlyRate: z.number().nullish(),
  startDate: z.coerce.date().nullish(),
  endDate: z.coerce.date().nullish(),
  remainingBalance: z.number().nullish(),
  notes: z.string().nullish(),
});

// GET /api/loans?propertyId=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId } = req.query as { propertyId?: string };
    const loans = await prisma.loan.findMany({
      where: propertyId ? { propertyId } : {},
      include: { property: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(loans);
  } catch (err) {
    next(err);
  }
});

// POST /api/loans
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = LoanSchema.parse(req.body);
    const loan = await prisma.loan.create({ data });
    res.status(201).json(loan);
  } catch (err) {
    next(err);
  }
});

// PUT /api/loans/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = LoanSchema.partial().parse(req.body);
    const loan = await prisma.loan.update({ where: { id: req.params.id }, data });
    res.json(loan);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/loans/:id
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.loan.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
