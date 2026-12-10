import { describe, expect, it } from 'vitest';
import { assessmentWorld, createClock } from './helpers/fakes.js';

describe('listCatalogPrices', () => {
  it('uses a native price and converts a missing native price', async () => {
    const domain = assessmentWorld().domain(createClock());
    const gbp = await domain.listCatalogPrices({ currency: 'GBP' });
    const lamp = gbp.products.find((product) => product.id === 'gbp-lamp');
    const cable = gbp.products.find((product) => product.id === 'eur-cable');
    expect(lamp?.unitNetMinor).toBe(2200);
    expect(lamp?.convertedFrom).toBeNull();
    expect(cable?.unitNetMinor).toBe(1282);
    expect(cable?.convertedFrom).toBe('EUR');
  });

  it('omits a product with neither price', async () => {
    const domain = assessmentWorld().domain(createClock());
    const listed = await domain.listCatalogPrices({ currency: 'GBP' });
    expect(listed.products.some((product) => product.id === 'unpriced')).toBe(false);
    expect(listed.omitted).toContainEqual({ id: 'unpriced', code: 'product_not_priced' });
  });

  it('fails when a conversion needs a missing FX quote', async () => {
    const world = assessmentWorld();
    world.fx.delete('EUR:GBP');
    await expect(world.domain(createClock()).listCatalogPrices({ currency: 'GBP' })).rejects.toThrow(
      /FX quote EUR→GBP is not stored/,
    );
  });

  it('does not read FX when every priced product is native', async () => {
    const world = assessmentWorld();
    world.products.delete('eur-cable');
    world.fx.delete('EUR:GBP');
    const listed = await world.domain(createClock()).listCatalogPrices({ currency: 'GBP' });
    expect(listed.products.length).toBeGreaterThan(0);
  });

  it('filters by name or category and sorts by priced amount then id', async () => {
    const domain = assessmentWorld().domain(createClock());
    const lighting = await domain.listCatalogPrices({ currency: 'GBP', q: 'lighting' });
    expect(lighting.products.every((product) => product.category === 'lighting')).toBe(true);
    const named = await domain.listCatalogPrices({ currency: 'GBP', q: 'keyboard' });
    expect(named.products.map((product) => product.id)).toEqual(['keyboard']);
    const desc = await domain.listCatalogPrices({ currency: 'GBP', order: 'desc' });
    const amounts = desc.products.map((product) => product.unitNetMinor);
    expect(amounts).toEqual([...amounts].sort((left, right) => right - left));
  });

  it('pages 20 products and returns next and previous cursors', async () => {
    const world = assessmentWorld();
    for (let index = 0; index < 25; index += 1) {
      world.addProduct({
        id: `page-${String(index).padStart(2, '0')}`,
        name: `Page ${index}`,
        shortDescription: 'paging',
        category: 'stationery',
        gbpMinor: 100 + index,
        eurMinor: 100 + index,
        inStock: 1,
        allowSellingWhenOutOfStock: false,
      });
    }
    const domain = world.domain(createClock());
    const first = await domain.listCatalogPrices({ currency: 'GBP', order: 'asc' });
    expect(first.limit).toBe(20);
    expect(first.products).toHaveLength(20);
    expect(first.nextCursor).not.toBeNull();
    expect(first.previousCursor).toBeNull();
    const second = await domain.listCatalogPrices({
      currency: 'GBP',
      order: 'asc',
      cursor: first.nextCursor ?? undefined,
    });
    expect(second.previousCursor).not.toBeNull();
    expect(second.products[0]?.id).not.toBe(first.products[0]?.id);
    const ids = new Set(first.products.map((product) => product.id));
    expect(second.products.some((product) => ids.has(product.id))).toBe(false);
  });

  it('returns requested ids without paging', async () => {
    const domain = assessmentWorld().domain(createClock());
    const listed = await domain.listCatalogPrices({ currency: 'GBP', ids: ['keyboard', 'missing'] });
    expect(listed.products.map((product) => product.id)).toEqual(['keyboard']);
    expect(listed.nextCursor).toBeNull();
    expect(listed.previousCursor).toBeNull();
  });
});
