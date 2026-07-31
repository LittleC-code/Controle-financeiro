import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { CsrfGuard } from './csrf.guard';

describe('CsrfGuard', () => {
  const guard = new CsrfGuard();
  const context = (method: string, origin?: string) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ method, headers: { origin } }),
      }),
    }) as unknown as ExecutionContext;

  it('permite leituras sem origem', () => {
    expect(guard.canActivate(context('GET'))).toBe(true);
  });

  it('rejeita mutação de origem diferente', () => {
    expect(() => guard.canActivate(context('POST', 'https://attacker.invalid'))).toThrow(
      ForbiddenException,
    );
  });
});
