import 'reflect-metadata';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { onSlowQuery } from '@e-commerce/data';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { requestContext } from './logging/request-context.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useLogger(new ConsoleLogger({ json: true, logLevels: ['log', 'warn', 'error', 'fatal'] }));
  configureApp(app);
  const slowQuery = new Logger('SlowQuery');
  onSlowQuery((event) => {
    const requestId = requestContext.getStore()?.requestId;
    slowQuery.warn('slow query', {
      durationMs: event.durationMs,
      query: event.query,
      ...(requestId ? { requestId } : {}),
    });
  });
  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();
