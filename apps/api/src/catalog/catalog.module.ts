import { Module } from '@nestjs/common';
import { DomainModule } from '../domain/domain.module.js';
import { CatalogController } from './catalog.controller.js';

@Module({
  imports: [DomainModule],
  controllers: [CatalogController],
})
export class CatalogModule {}
