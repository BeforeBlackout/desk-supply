import { prisma } from '@e-commerce/data';
import type { DomainServices } from '@e-commerce/domain';
import { NestFactory } from '@nestjs/core';
import { DOMAIN, DomainModule } from './domain/domain.module.js';

const app = await NestFactory.createApplicationContext(DomainModule);
try {
  const domain = app.get<DomainServices>(DOMAIN);
  await domain.refreshFx();
  await domain.refreshVat();
} finally {
  await app.close();
  await prisma.$disconnect();
}
