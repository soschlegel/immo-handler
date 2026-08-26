import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireEditor } from '../middleware/auth';

const router = Router();

// GET /api/settings — öffentlich (z. B. registration_enabled für Login-Seite)
router.get('/', async (_req, res, next) => {
  try {
    const settings = await prisma.setting.findMany();
    const map: Record<string, string> = {};
    for (const s of settings) map[s.key] = s.value;
    // KI-Parsing verfügbar? (kein Secret, nur Feature-Flag)
    map['ai_parsing_available'] = process.env.ANTHROPIC_API_KEY ? 'true' : 'false';
    res.json(map);
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings
router.put('/', authenticate, requireEditor, async (req, res, next) => {
  try {
    const { key, value } = z.object({ key: z.string(), value: z.string() }).parse(req.body);
    const setting = await prisma.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
    res.json(setting);
  } catch (err) {
    next(err);
  }
});

export default router;
