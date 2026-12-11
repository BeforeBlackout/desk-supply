import { prisma } from '@e-commerce/data';
import { Controller, Get, HttpException, HttpStatus, Inject } from '@nestjs/common';

export const HEALTH_CHECK = Symbol('HEALTH_CHECK');

export async function selectOne(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}

@Controller('health')
export class HealthController {
  constructor(@Inject(HEALTH_CHECK) private readonly ping: () => Promise<void>) {}

  @Get()
  async check(): Promise<{ ok: true }> {
    try {
      await this.ping();
      return { ok: true };
    } catch {
      throw new HttpException({ ok: false }, HttpStatus.SERVICE_UNAVAILABLE);
    }
  }
}
