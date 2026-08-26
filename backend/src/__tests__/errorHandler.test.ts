import { describe, it, expect, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { errorHandler } from '../middleware/errorHandler';

function mockRes() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: { error?: string } };
}

describe('errorHandler', () => {
  it('gibt 400 mit Details bei ZodError zurück', () => {
    const res = mockRes();
    let zodError: unknown;
    try {
      z.object({ name: z.string() }).parse({});
    } catch (e) {
      zodError = e;
    }
    errorHandler(zodError, {} as Request, res, vi.fn() as NextFunction);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('Validierungsfehler');
  });

  it('gibt 500 bei generischen Fehlern zurück', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = mockRes();
    errorHandler(new Error('boom'), {} as Request, res, vi.fn() as NextFunction);
    expect(res.statusCode).toBe(500);
  });
});
