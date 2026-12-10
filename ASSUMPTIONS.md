# Assumptions

These are the business assumptions already used by the order rules.

- Orders are for GB or IE, in GBP or EUR. Checkout uses the customer's stored `deliveryCountry` and `orderCurrency` and cannot change either.
- Browse currency is the shopper's choice until checkout matches exactly one customer. The order then uses that customer's currency.
- Prices are ex-VAT minor units. The native price in the requested currency is used when it is stored. The other currency is converted only when the native price is missing. A product with neither price is omitted and cannot be ordered.
- The catalog converts with the stored FX quote. Checkout reads the stored FX quote and the stored VAT rate. A missing VAT rate blocks checkout. A missing FX quote blocks create-order only when a line needs that conversion.
- On create, the order stores the FX rate used, or null when no line was converted, the VAT percent, and the minor-unit totals. A later rate refresh does not change that order.
- Coupons apply in the order sent. Each one discounts the remaining ex-VAT amount of matching lines. A coupon with no category matches every line. A product category of lighting, stationery, storage, or none is discounted only by a coupon with no category. VAT is applied once, on each line, after every coupon.
- The email must match exactly one customer. The match is case-sensitive. Zero matches or more than one match stops the order. The assessment leaves email non-unique; this checkout rule fails closed on duplicates until a unique constraint or pick rule lands.
- A line may exceed `inStock` only when `allowSellingWhenOutOfStock` is true. Creating an order decrements stock. An oversell product can go below zero. A failed payment keeps the reservation. Unpaid expiry puts the quantity back and increments `abandonedOrdersCount`. Successful payment keeps the decrement and increments `completedOrdersCount`.
- A repeated place of the same email, lines, and coupons is the original order and reserves stock once. A different order is a new reservation.
- A full refund of a confirmed, paid order sets both statuses to `refunded` and restocks. It does not change `completedOrdersCount` or `abandonedOrdersCount`.
- Partial refunds, login, customer management, and product management are out of scope.
- The confirmation email uses the order snapshot. The screen does not send it. A failed delivery leaves the order paid.
- The all-orders list has no access check. That is a local choice, not a production access model.
