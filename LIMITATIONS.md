# Limitations

- There is no login. `/orders`, pay, and refund are open on the local API. A production deploy has to put access control in front of them first.
- There is no real payment, email, FX, or tax provider, and no cloud deploy.
- There is no partial refund.
- Email delivery is worker console log lines tagged `order-email`. The screen does not show email status.
- The worker can persist expiry and restore stock up to a minute after the deadline. The browser hides payment actions at the deadline according to its clock and refreshes the order. The API still decides whether payment is allowed, using Postgres `now()`.
- Checkout requires a quote for the current inputs, but the API reprices when it creates the order. An unfinished place stores its key, email, and coupons in `sessionStorage` for that tab; a reload of the same cart reuses the key; a second tab does not see it; changing the email, the lines, or the coupons drops it; a successful place removes it.
- While the worker is down, the API refuses payment after `expiresAt` and does not change the order or the stock. Payment stays `pending` or `failed`, stock stays reserved, and the next worker tick expires and restocks, 100 orders a minute per worker.
- Payment writes no outbox row. The worker discovers a confirmed paid order on a later minute, so the first confirmation attempt can wait up to about one minute. A failed confirmation stays `pending` for up to three attempts, then becomes `failed` and is not claimed again. An unreadable payload becomes `failed` on the first claim, without those three attempts, and nothing rewrites it or sends that email. A row that never succeeds keeps one slot in that batch of 100 until it fails or sends. The send runs inside the database transaction, so a crash after the sender accepts the message and before commit can deliver it twice.
- There is no health check. Another API or worker is safe because of the row locks. Postgres being down stops the API, the worker, and the shop's live reads.
- Two writers can disagree on a rate row's `lastOutcome` for one moment. The last good number stays.
- Duplicate customer emails are allowed. Checkout rejects an email that matches more than one row. Production should constrain or normalize email uniqueness.
- The GitHub link is how this work is handed over. This repository does not publish that link.
- Product images are static SVGs under `apps/web/public/desk-supply/`, keyed by product id in the shop's `artFor` map. The catalog API does not return image URLs. A usual production setup would store an image id or object key on the product row and serve files from object storage (for example S3), not ship art beside the Next app.
