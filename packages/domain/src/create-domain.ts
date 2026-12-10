import type { DomainPorts } from './ports/index.js';
import type { DomainServices } from './services/index.js';
import { createCatalogServices } from './services/list-catalog-prices.js';
import { createOrderServices } from './services/order-services.js';
import { createRefreshServices } from './services/refresh-rates.js';

/**
 * Composition root for the domain application layer.
 * Apps pass port implementations; receives a typed services object.
 */
export function createDomain(ports: DomainPorts): DomainServices {
  return {
    ...createRefreshServices(ports),
    ...createCatalogServices(ports),
    ...createOrderServices(ports),
  };
}
