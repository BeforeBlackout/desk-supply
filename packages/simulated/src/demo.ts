import { quoteFx } from './quote-fx.js';
import { vatRate } from './vat-rate.js';

const results = [
  await quoteFx({ base: 'GBP', quote: 'EUR', mode: 'ok' }),
  await quoteFx({ base: 'EUR', quote: 'GBP', mode: 'ok' }),
  await quoteFx({ base: 'GBP', quote: 'EUR', mode: '429' }),
  await quoteFx({ base: 'GBP', quote: 'EUR', mode: 'down' }),
  await vatRate({ country: 'GB', mode: 'ok' }),
  await vatRate({ country: 'IE', mode: 'ok' }),
];

for (const result of results) {
  console.log(JSON.stringify(result));
}
