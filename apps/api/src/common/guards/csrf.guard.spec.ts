import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SKIP_CSRF_KEY } from '../decorators/skip-csrf.decorator';
import { CsrfGuard } from './csrf.guard';

describe('CsrfGuard', () => {
  const guard = new CsrfGuard(new Reflector());
  const context = (method: string, origin?: string, handler = () => undefined) =>
    ({
      getHandler: () => handler,
      getClass: () => class TestController {},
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

  it('permite a exceção declarada explicitamente para webhooks externos', () => {
    const handler = () => undefined;
    Reflect.defineMetadata(SKIP_CSRF_KEY, true, handler);

    expect(guard.canActivate(context('POST', undefined, handler))).toBe(true);
  });
});
