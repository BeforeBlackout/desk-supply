# Unit 03: Catalog prices

## Goal

`GET /catalog?currency=GBP` or `EUR` prices every product that has a usable ex-VAT price in that currency. With no `ids`, the body is one page of 20, sorted by that price then `id`, plus `total`, `nextCursor`, and `previousCursor`. `q` filters the name or category before the page. `order` is `asc` or `desc`. `ids=keyboard,mouse` returns only those products and does not page. A native minor price is used as stored. A price that exists only in the other currency is converted with the stored FX quote. A product with neither price, and an id that is not stored, is left out of the body. The shop loads the first 20 and appends each following cursor with Load more. The cart and the checkout lines load by ids. Discount, VAT, and placing an order stay as they are.

## Design

The shop calls this route with the currency selected in the header, and calls it again whenever that control changes. The cart stores product ids and quantities in `localStorage`. The cart drawer and checkout call the same route with those ids. The screens show `unitNetMinor` from the latest response. Multiplying by a cart quantity is display arithmetic. Currency conversion stays on this route. Pictures stay the local art keyed by product id. A product with no drawing still shows its name, category, and price. After a successful response, an id that was asked for and is missing is removed from the cart.

The response is one currency for the whole page. There is no customer, email, VAT, or stock on it. `category` is `furniture`, `electronics`, `lighting`, `stationery`, `storage`, or `null`. `convertedFrom` is `null` when the minor price was stored in the requested currency, and `GBP` or `EUR` when it was converted. `total` counts priced products after the search and before the page. `limit` is 20. Cursors are opaque. A request with `ids` sets both cursors to null.

```json
{
  "currency": "GBP",
  "total": 53,
  "limit": 20,
  "nextCursor": "<opaque>",
  "previousCursor": null,
  "products": [
    {
      "id": "eur-cable",
      "name": "Charging cable",
      "shortDescription": "A charging cable priced in euros only.",
      "category": "electronics",
      "unitNetMinor": 1282,
      "convertedFrom": "EUR"
    }
  ]
}
```

A page is ordered by `unitNetMinor`, then `id` ascending. `ids` results stay ordered by `id`. The cursor is a keyset on that priced order. The priced set is sliced after conversion, because the amount depends on the stored FX quote.

## Implementation

### Request

Add `CatalogQuery` in `packages/data`. It is the class-validator class for this query, not a database row.

- `currency` is required and is only `GBP` or `EUR`.
- `ids` is optional. `keyboard,mouse` asks for those products. Spaces around commas are ignored. No `ids` means a page of the catalog. An empty `ids` value is 400. When `ids` is set, `q`, `order`, and `cursor` are ignored.
- `q` is optional, at most 100 characters. Blank means no filter. The match is a case-insensitive substring of the name or category.
- `order` is optional, `asc` or `desc`. Missing means `asc`.
- `cursor` is optional. An unreadable cursor is 400 with `{ code: "invalid_cursor", message }`. The page size is fixed at 20 and is not a query parameter.

Install `class-validator` and `class-transformer` on `@e-commerce/data` and on `apps/api`. Register Nest's `ValidationPipe` globally with `whitelist`, `forbidNonWhitelisted`, and `transform`. A missing currency, a value other than `GBP` or `EUR`, or an extra query key such as `email` is 400 and does not reach the domain.

`GET /catalog` reads that query. There is no body.

### Pricing

`packages/domain` owns the price rule. The controller logs and maps HTTP. It does not convert.

A usable price is a non-negative integer. A missing key, a float, a negative number, or any other JSON value is not a price in that currency. The data package parses `priceList` and hands the domain plain values: `id`, `name`, `shortDescription`, `category`, `gbpMinor`, and `eurMinor`. `gbpMinor` and `eurMinor` are `number | null`.

For each product, in the requested currency:

- Both sides missing: omit it. Reason `product_not_priced`.
- The requested currency has a usable price: use that integer. `convertedFrom` is `null`. Do not read a rate for that product.
- Only the other currency has a usable price: convert that integer with the stored quote from the other currency into the requested currency.

Conversion uses the stored decimal string, not a JavaScript number and not `100/117`. Treat the ten digits after the decimal point as an integer of scale 10. Multiply the source minor units by that integer, then divide by `10^10`, rounding half away from zero. A remainder of exactly half rounds away from zero. No new math package.

With the seeded quotes:

| Product | Request | Quote | Result |
| --- | --- | --- | --- |
| `keyboard` | GBP | none | `4800`, `convertedFrom` null |
| `keyboard` | EUR | none | `5600`, `convertedFrom` null |
| `gbp-lamp` | EUR | GBP→EUR `1.1700000000` | `2200 * 1.17 = 2574`, `convertedFrom` `GBP` |
| `eur-cable` | GBP | EUR→GBP `0.8547008547` | `1500 * 0.8547008547 = 1282.05128205`, which rounds to `1282`, `convertedFrom` `EUR` |

The domain returns the priced rows, the omitted ids, the match total, and the next and previous keyset positions. The HTTP body is `{ currency, total, limit, nextCursor, previousCursor, products }`. The cursors are opaque strings.

The API loads the one opposite quote on each request: EUR→GBP when the currency is GBP, and GBP→EUR when it is EUR. It passes the canonical 10-decimal string, or `null` when that row is absent. The domain throws an `Error` only when a remaining product needs that rate and the rate is `null`. The message names the pair, for example `FX quote EUR→GBP is not stored.` The controller does not catch it. Nest answers 500. There is no `rates_unavailable` body and no partial list. When no remaining product needs the rate, a null quote does not fail the request.

The read uses the stored number from unit 2, including after a failed refresh. This route does not call `packages/simulated`, does not read VAT, and does not snapshot a rate onto an order.

### Log

On a successful response, the API writes one Nest warning per omitted product. The line contains the product id and `product_not_priced`. Nothing is stored. The seeded `unpriced` row is the warning on a normal database. A 500 from a missing quote does not need that warning.

### Wiring

Add a product read and an FX-quote read to the domain ports. Both are optional on `createDomain` so the worker process stays as it is. The API passes both. The worker does not call the catalog use case.

`listCatalogPrices` is the domain service. The repository in `packages/data` implements the reads with Prisma. Domain code does not import Prisma, Nest, or `@e-commerce/data`.

## Dependencies

- Unit 1 product rows and unit 2 FX quotes
- `class-validator` and `class-transformer` on `@e-commerce/data` and `apps/api`

## Out of scope

- Email lookup, the customer envelope, VAT, coupons, stock, and creating an order
- The orders list, which still uses its local preview data
- Mapping a missing FX row to `rates_unavailable` or 503 on this route
- Calling `packages/simulated` during browse
- A page-size control. The page is always 20
- CORS, automated tests, and removing the existing hello route

## Decisions

- Browse prices follow the selected currency. The customer's `orderCurrency` is for the order, which is a later unit. This route therefore takes `currency` and does not take `email`.
- The header can change currency after a response. The shop requests the catalog again and shows the new minor units. It does not convert locally. The price spinner already covers that wait.
- A product with neither usable price is omitted and logged. The shop will not show a card with no amount.
- The seeded FX rows, and the rule that a failed refresh keeps them, are the normal read. A missing row that a conversion needs is a broken cache: the request throws and the status is 500.
- Checkout still uses `rates_unavailable` when a stored quote or VAT rate is missing. This unit does not change that code.
- Money stays an integer minor unit. Scale-10 integer arithmetic keeps the stored decimal exact.
- Checkout email matching is not built here. When it is, the check is `IsEmail`, then an exact case-sensitive match on `Customer.email`.

## Open questions

- None

## Verify when done

- [x] `GET /catalog?currency=GBP` returns 200 and `{ currency, total, limit, nextCursor, previousCursor, products }`. The first page has 20 products, `limit` is 20, and `total` counts every priced product. `keyboard` is `4800` with `convertedFrom` null. `eur-cable` is `1282` with `convertedFrom` `EUR`. `unpriced` is absent. Passing `nextCursor` returns the following page. An unreadable cursor is 400.
- [x] `GET /catalog?currency=GBP&ids=keyboard,mouse` returns only those two products. `ids=missing,keyboard` returns keyboard. An empty `ids` is 400.
- [x] The API log for a full GBP request contains one warning with `unpriced` and `product_not_priced`.
- [x] `GET /catalog?currency=EUR` returns `keyboard` at `5600` and `gbp-lamp` at `2574` with `convertedFrom` `GBP`.
- [x] The body has no customer, email, VAT, or stock fields.
- [x] `GET /catalog` and `GET /catalog?currency=USD` return 400.
- [x] `GET /catalog?currency=GBP&email=ada@example.com` returns 400.
- [x] With `fx-eur-gbp` removed, `GET /catalog?currency=GBP` returns 500 and no product list. `GET /catalog?currency=EUR` still returns 200. `pnpm db:seed` restores the row, and the GBP request returns 200 again.
- [x] `apps/api` does not import `@e-commerce/simulated`.
- [x] No new test file or test script
- [x] No TypeScript errors in `@e-commerce/domain`, `@e-commerce/data`, or `apps/api`
- [x] The shop lists the first 20 priced products and Load more appends the next 20 until the cursor is empty. The heading count is the full match. Search and price sort ask the API and replace the list with the first 20. Switching to GBP shows Charging cable at £12.82, converted from EUR. The cart and checkout show the stored line at that unit price.
- [x] `pnpm build` passes for `@e-commerce/data`, `@e-commerce/domain`, and the API. The web app still has the existing `onKeyDown` type error in `components/orders-screen.tsx`.
