# Deployment

None of the steps below are done in this assessment. The production diagram is in [ARCHITECTURE.md](ARCHITECTURE.md). Local setup is in [README.md](README.md).

- Replace `packages/simulated` with a live FX and tax client behind the same source ports. Keep the worker's 30-minute FX refresh and the daily VAT refresh, and keep the last good row when a refresh fails.
- Replace the log mailer with a real sender. Keep the outbox, the failed-then-retry behavior, and the rule that a send failure leaves the order paid.
- Replace the shopper's success or failure command with a payment provider. Keep the paid-order transaction and the `order.paid` log after that commit.
- Add access control in front of the all-orders list, pay, and refund before those routes are exposed.
- Run more than one API instance and more than one worker. The row locks are what make the sweeps safe. Keep the clocks on those machines synced. Pay and expiry compare `expiresAt` to the clock of the process doing the work.
- Put secrets, including the database URL, in the host environment. `.env` is for the local machine.
- Add metrics and tracing when an observability choice exists. There is not one yet.
- CI already builds and tests. It does not deploy. A deploy job would be a later change, outside this repository.
