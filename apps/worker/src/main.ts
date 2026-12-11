import 'reflect-metadata';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { onSlowQuery } from '@e-commerce/data';
import { AppModule } from './app.module.js';
import { jobContext } from './logging/job-context.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useLogger(new ConsoleLogger({ json: true, logLevels: ['log', 'warn', 'error', 'fatal'] }));
  app.enableShutdownHooks();
  const slowQuery = new Logger('SlowQuery');
  onSlowQuery((event) => {
    const job = jobContext.getStore()?.job;
    slowQuery.warn('slow query', {
      durationMs: event.durationMs,
      query: event.query,
      ...(job ? { job } : {}),
    });
  });
  await app.listen(process.env.PORT ?? 3002);
}

await bootstrap();
