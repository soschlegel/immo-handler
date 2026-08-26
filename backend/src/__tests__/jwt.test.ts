import { describe, it, expect } from 'vitest';
import { signAccess, signRefresh, verifyAccess, verifyRefresh } from '../utils/jwt';

describe('jwt utils', () => {
  it('signiert und verifiziert Access-Token mit Rolle', () => {
    const token = signAccess('user-1', 'VIEWER');
    const payload = verifyAccess(token);
    expect(payload.sub).toBe('user-1');
    expect(payload.role).toBe('VIEWER');
  });

  it('nutzt EDITOR als Standardrolle', () => {
    const payload = verifyAccess(signAccess('user-2'));
    expect(payload.role).toBe('EDITOR');
  });

  it('signiert und verifiziert Refresh-Token', () => {
    const token = signRefresh('user-3');
    expect(verifyRefresh(token).sub).toBe('user-3');
  });

  it('lehnt Access-Token mit falschem Secret als Refresh ab', () => {
    const token = signAccess('user-4');
    expect(() => verifyRefresh(token)).toThrow();
  });
});
