import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { config } from '../../config/env';

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;

    const origin = request.headers.origin;
    if (!origin && config.nodeEnv !== 'production') return true;
    if (origin !== config.frontendUrl) {
      throw new ForbiddenException('Origem da requisição não autorizada.');
    }
    return true;
  }
}
