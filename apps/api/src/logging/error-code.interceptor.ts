import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { type Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { errorCodeFromException } from './access-log.js';

@Injectable()
export class ErrorCodeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      catchError((error: unknown) => {
        const code = errorCodeFromException(error);
        if (code) res.locals.errorCode = code;
        return throwError(() => error);
      }),
    );
  }
}
