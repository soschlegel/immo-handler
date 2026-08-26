import { describe, it, expect, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { authenticate, requireEditor } from '../middleware/auth';
import { signAccess } from '../utils/jwt';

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
  return res as unknown as Response & { statusCode: number; body: unknown };
}

describe('authenticate', () => {
  it('lehnt Requests ohne Header ab', () => {
    const res = mockRes();
    const next = vi.fn();
    authenticate({ headers: {} } as Request, res, next as NextFunction);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('lehnt ungültige Token ab', () => {
    const res = mockRes();
    const next = vi.fn();
    authenticate({ headers: { authorization: 'Bearer kaputt' } } as Request, res, next);
    expect(res.statusCode).toBe(401);
  });

  it('setzt userId und userRole bei gültigem Token', () => {
    const req = { headers: { authorization: `Bearer ${signAccess('u1', 'VIEWER')}` } } as Request;
    const next = vi.fn();
    authenticate(req, mockRes(), next);
    expect(next).toHaveBeenCalled();
    expect(req.userId).toBe('u1');
    expect(req.userRole).toBe('VIEWER');
  });
});

describe('requireEditor', () => {
  it('blockt VIEWER', () => {
    const res = mockRes();
    const next = vi.fn();
    requireEditor({ userRole: 'VIEWER' } as Request, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('lässt EDITOR durch', () => {
    const next = vi.fn();
    requireEditor({ userRole: 'EDITOR' } as Request, mockRes(), next);
    expect(next).toHaveBeenCalled();
  });
});
