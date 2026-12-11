import { Module } from '@nestjs/common';
import { HEALTH_CHECK, HealthController, selectOne } from './health.controller.js';

@Module({
  controllers: [HealthController],
  providers: [{ provide: HEALTH_CHECK, useValue: selectOne }],
})
export class HealthModule {}
