import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const TicketSchema = z.object({
  propertyId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullish(),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING', 'DONE']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  category: z.string().nullish(),
  dueDate: z.coerce.date().nullish(),
});

// GET /api/tickets?propertyId=&status=
router.get('/', async (req, res, next) => {
  try {
    const { propertyId, status } = req.query as { propertyId?: string; status?: string };
    const tickets = await prisma.ticket.findMany({
      where: {
        ...(propertyId ? { propertyId } : {}),
        ...(status ? { status: status as never } : {}),
      },
      include: { property: { select: { id: true, name: true } } },
      orderBy: [{ status: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
    });
    res.json(tickets);
  } catch (err) {
    next(err);
  }
});

// GET /api/tickets/:id
router.get('/:id', async (req, res, next) => {
  try {
    const ticket = await prisma.ticket.findUnique({
      where: { id: req.params.id },
      include: { property: { select: { id: true, name: true } } },
    });
    if (!ticket) {
      res.status(404).json({ error: 'Ticket nicht gefunden' });
      return;
    }
    res.json(ticket);
  } catch (err) {
    next(err);
  }
});

// POST /api/tickets
router.post('/', requireEditor, async (req, res, next) => {
  try {
    const data = TicketSchema.parse(req.body);
    const ticket = await prisma.ticket.create({ data });
    res.status(201).json(ticket);
  } catch (err) {
    next(err);
  }
});

// PUT /api/tickets/:id
router.put('/:id', requireEditor, async (req, res, next) => {
  try {
    const data = TicketSchema.partial().parse(req.body);
    const ticket = await prisma.ticket.update({ where: { id: req.params.id }, data });
    res.json(ticket);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/tickets/:id
router.delete('/:id', requireEditor, async (req, res, next) => {
  try {
    await prisma.ticket.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
