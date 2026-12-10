# Limitations

- There is no login. `/orders`, pay, and refund are open on the local API. A production deploy has to put access control in front of them first.
- There is no real payment, email, FX, or tax provider, and no cloud deploy.
- There is no partial refund.
- Email delivery is worker console log lines tagged `order-email`. The screen does not show email status.
- Expiry can land up to a minute after the deadline.
- Two writers can disagree on a rate row's `lastOutcome` for one moment. The last good number stays.
- The GitHub link is how this work is handed over. This repository does not publish that link.
