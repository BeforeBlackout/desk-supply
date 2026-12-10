# Limitations

- There is no login. `/orders`, pay, and refund are open on the local API. A production deploy has to put access control in front of them first.
- There is no real payment, email, FX, or tax provider, and no cloud deploy.
- There is no partial refund.
- Email delivery is worker console log lines tagged `order-email`. The screen does not show email status.
- The worker can persist expiry and restore stock up to a minute after the deadline. The browser hides payment actions at the deadline according to its clock and refreshes the order. The API still decides whether payment is allowed.
- The shop's order cache lives in each web process. Two web processes can show different order reads until an entry expires or a place, pay, or refund on that process clears it.
- Checkout requires a quote for the current inputs, but the API reprices when it creates the order. Checkout placement retries reuse a key only within the same visit; an unfinished attempt is not recovered after reload.
- The API and the worker compare `expiresAt` to the clock of the process doing the work. Machines that run more than one API or worker have to keep those clocks synced. A skewed clock can accept a payment another machine would refuse.
- Two writers can disagree on a rate row's `lastOutcome` for one moment. The last good number stays.
- The GitHub link is how this work is handed over. This repository does not publish that link.
- Product images are static SVGs under `apps/web/public/desk-supply/`, keyed by product id in the shop's `artFor` map. The catalog API does not return image URLs. A usual production setup would store an image id or object key on the product row and serve files from object storage (for example S3), not ship art beside the Next app.
