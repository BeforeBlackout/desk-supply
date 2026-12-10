import { Inject, Injectable } from '@nestjs/common';
import type { DomainServices, Result } from '@e-commerce/domain';
import { DomainException } from '../common/domain-exception.js';
import { DOMAIN } from '../domain/domain.module.js';

@Injectable()
export class CustomersService {
  constructor(@Inject(DOMAIN) private readonly domain: DomainServices) {}

  findCustomer(email: string) {
    return this.unwrap(this.domain.findCustomer(email));
  }

  private async unwrap<T>(pending: Promise<Result<T>>): Promise<T> {
    const result = await pending;
    if (!result.ok) throw new DomainException('customer', result);
    return result.value;
  }
}
