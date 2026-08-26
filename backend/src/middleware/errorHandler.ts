import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Validierungsfehler', details: err.errors });
    return;
  }
  // Upload-Fehler (Multer/fileFilter) als 400 statt 500
  if (err instanceof Error && (err.name === 'MulterError' || err.message.includes('erlaubt'))) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Interner Serverfehler' });
}
