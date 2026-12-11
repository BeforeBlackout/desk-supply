# Deployment

None of the steps below are done in this assessment. The production diagram is in [ARCHITECTURE.md](ARCHITECTURE.md). Local setup is in [README.md](README.md).

- Replace `packages/simulated` with a live FX and tax client behind the same source ports. Keep the worker's 30-minute FX refresh and the daily VAT refresh, and keep the last good row when a refresh fails.
- Replace the log mailer with a real sender. Keep the outbox, the claim lease, the three-attempt then `failed` rule, and the rule that a send failure leaves the order paid. A crash after the sender accepts the message and before the outcome commits can still deliver twice. Give that sender an idempotency key.
- Replace the shopper's success or failure command with a payment provider. Keep the paid-order transaction and the `order.paid` log after that commit. A real provider needs its own idempotency key, and a charge that succeeded while the paid-order commit failed needs a later reconciliation pass.
- Add access control in front of the all-orders list, pay, and refund before those routes are exposed.
- Run more than one API instance and more than one worker. The row locks are what make the sweeps safe. Pay and expiry use Postgres `now()`, so host clock sync is not required for those checks.
- Prefer a unique normalized `Customer.email` (or a deterministic match rule) before production so duplicate rows cannot block checkout.
- Put secrets, including the database URL, in the host environment. `.env` is for the local machine.
- CI already builds and tests. It does not deploy. A deploy job would be a later change, outside this repository.
