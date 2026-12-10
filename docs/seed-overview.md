# Seed overview

`pnpm db:seed` loads these customers and the products in [catalog-products.md](catalog-products.md). `pnpm dev` starts the worker, which expires unpaid orders and sends the confirmation. Re-seeding upserts customers, products, and rates, and does not insert orders.

For a clean manual-test round (drop DB, migrate, seed):

```bash
pnpm exec dotenv -e .env -- pnpm --filter @e-commerce/data exec prisma migrate reset --force
```

## Customers

| Id | Name | Email | Country | Currency | Coupons |
| --- | --- | --- | --- | --- | --- |
| `cust-gb` | GB shopper | `ada@example.com` | GB | GBP | play set (19 codes) — see below |
| `cust-a` | Shopper A | `a@gmail.com` | GB | GBP | same play set as Ada |
| `cust-b` | Shopper B | `b@gmail.com` | GB | GBP | same play set as Ada |
| `cust-c` | Shopper C | `c@gmail.com` | GB | GBP | none |
| `cust-ie` | IE shopper | `caoimhe@example.com` | IE | EUR | `ELEC5` 5% electronics only |
| `cust-d` | Shopper D | `d@gmail.com` | IE | EUR | same play set as Ada |
| `cust-e` | Shopper E | `e@gmail.com` | IE | EUR | same play set as Ada |
| `cust-dup-a` | Duplicate shopper A | `dup@example.com` | GB | GBP | none |
| `cust-dup-b` | Duplicate shopper B | `dup@example.com` | IE | EUR | none |

`a@`–`e@gmail.com` are short emails for manual checkout. Caoimhe keeps a single electronics coupon so carts without electronics show no eligible codes. `d@` and `e@` are Ireland shoppers with the full play set. `dup@example.com` matches two customers, so checkout stops. An unknown email stops too. VAT is 20% for GB and 23% for IE. A lighting, stationery, or storage line takes a discount from its category coupon or from a no-category coupon (`ALL*`).

## Play coupons (Ada, a@, b@, d@, e@)

| Code | Percent | Category | Expired |
| --- | --- | --- | --- |
| `FURN10` | 10 | furniture | no |
| `FURN20` | 20 | furniture | no |
| `FURN5` | 5 | furniture | no |
| `ELEC10` | 10 | electronics | no |
| `ELEC15` | 15 | electronics | no |
| `ELEC25` | 25 | electronics | no |
| `LIGHT10` | 10 | lighting | no |
| `LIGHT20` | 20 | lighting | no |
| `STAT10` | 10 | stationery | no |
| `STAT15` | 15 | stationery | no |
| `STORE5` | 5 | storage | no |
| `STORE15` | 15 | storage | no |
| `ALL5` | 5 | every product | no |
| `ALL15` | 15 | every product | no |
| `ALL25` | 25 | every product | no |
| `GONE20` | 20 | electronics | yes |
| `GONEFURN` | 30 | furniture | yes |
| `GONELIGHT` | 40 | lighting | yes |
| `GONEALL` | 50 | every product | yes |

E2e still uses `FURN10`, `ALL15`, `GONE20` on Ada and `ELEC5` on Caoimhe.

## Product edges

The full list is [catalog-products.md](catalog-products.md): 54 products are seeded, 53 have a price, and the shop loads 20 at a time. These rows exist to exercise a rule.

| Id | Name | Why it is seeded |
| --- | --- | --- |
| `gbp-lamp` | Desk lamp | GBP only. An EUR browse converts it |
| `eur-cable` | Charging cable | EUR only. A GBP browse converts it |
| `unpriced` | Unpriced sample | Neither price. The catalog omits it |
| `oversell-clip` | Cable clip | Stock 0, selling when out of stock allowed, no category |
| `sold-out-chair` | Spare chair | Stock 0, selling when out of stock refused |
| `last-unit` | Last notebook | One unit, so two orders cannot both reserve it |
| `floor-uplight` | Floor uplight | Lighting, GBP only, stock 0 |
| `binder-clips` | Binder clip tin | Stationery, EUR only, stock 0, selling when out of stock allowed |
|