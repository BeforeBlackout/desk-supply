import { Logger, ValidationPipe, type INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  accessLogLevel,
  errorCodeFromBody,
  requestPath,
  resolveRequestId,
  singleHeader,
} from './logging/access-log.js';
import { ErrorCodeInterceptor } from './logging/error-code.interceptor.js';
import { requestContext } from './logging/request-context.js';

const httpLogger = new Logger('Http');

function logRequest(fields: {
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  code?: string;
}): void {
  const level = accessLogLevel(fields.status);
  if (level === 'error') httpLogger.error('request', fields);
  else if (level === 'warn') httpLogger.warn('request', fields);
  else httpLogger.log('request', fields);
}

export function configureApp(app: INestApplication): INestApplication {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = resolveRequestId(singleHeader(req.headers['x-request-id']), randomUUID);
    res.setHeader('X-Request-Id', requestId);
    const started = performance.now();
    res.on('finish', () => {
      const code = errorCodeFromBody({ code: res.locals.errorCode });
      logRequest({
        requestId,
        method: req.method,
        path: requestPath(req.originalUrl),
        status: res.statusCode,
        durationMs: Math.round(performance.now() - started),
        ...(code ? { code } : {}),
      });
    });
    requestContext.run({ requestId }, () => next());
  });
  app.useGlobalInterceptors(new ErrorCodeInterceptor());
  return app;
}
