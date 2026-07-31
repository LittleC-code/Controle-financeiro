import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const requestId = (request.headers['x-request-id'] as string | undefined) ?? randomUUID();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const detail = exception instanceof HttpException ? exception.getResponse() : null;
    const body = typeof detail === 'string' ? { message: detail } : (detail ?? {});

    if (status >= 500) {
      console.error(JSON.stringify({ level: 'error', requestId, path: request.url, status }));
    }

    response.status(status).json({
      statusCode: status,
      ...body,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
