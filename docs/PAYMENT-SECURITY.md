# Iwulo Payment Security Architecture

This document defines non-negotiable controls for any feature that moves, receives, credits, vends, refunds, or settles money.

## Core invariants

1. **Secrets are server-side only.** Provider secret keys, webhook secrets, signing secrets, BVNs, and settlement credentials must never be rendered into browser HTML, WhatsApp messages, client JavaScript, logs, or public metadata.

2. **A payment reference is bound to one provider, use case, and amount.** `PaymentRoute` is the audit record. Once a route exists, the provider and amount cannot silently change.

3. **No post-dispatch fallback.** If an upstream API call fails after Iwulo has sent the request, do not retry the same payment against another provider. The first provider may have accepted the request even if its response was lost. A new customer attempt must use a new reference.

4. **Fallback is pre-request only.** Circuit breakers may route a NEW payment around a provider already known to be unhealthy. They must not reroute an in-flight payment.

5. **Webhooks are never trusted by URL reachability alone.** Verify provider signatures using constant-time comparison; requery the provider server-to-server for successful payment events where supported; and match provider, internal reference, currency, and amount before crediting or fulfilling value.

6. **Webhook processing is idempotent and retryable.** Events transition through PROCESSING → COMPLETED or FAILED. A failed/stale event can be reclaimed; a completed event cannot be replayed.

7. **Ledger writes are atomic.** Transaction completion and wallet balance credit/debit must occur in the same database transaction when they represent one financial event.

8. **Received-but-uncredited money must remain visible.** KYC or wallet-limit failures after inbound money is received must be recorded as PAID/held and escalated for reconciliation. Never discard an inbound payment silently.

9. **Use cryptographically strong references.** Financial references and provider request IDs must use `crypto.randomBytes`/`randomUUID`, never `Math.random()`.

10. **Sandbox and live credentials are explicitly separated.** New providers and new money flows must pass sandbox end-to-end tests before live credentials or live feature flags are enabled.

11. **Database schema changes fail closed.** Production startup must never use `prisma db push --accept-data-loss`. Migration history must be reconciled before moving the production database to `prisma migrate deploy`.

12. **Provider-specific capabilities are explicit.** A provider may not be used for DVA, bank-transfer charge, payout, or checkout unless its adapter declares and implements that capability.

## Current provider posture

| Provider | Checkout | Direct bank-transfer charge | Dedicated account | Webhook protection |
| --- | --- | --- | --- | --- |
| Paystack | Yes | Yes | Yes | HMAC SHA-512 + server requery for charge success |
| Monnify | Yes | Yes | Yes | Production HMAC SHA-512 + server requery; sandbox unsigned events require requery |
| Fincra | Yes (initial rollout) | Not enabled yet | Not enabled yet | HMAC SHA-512 + server requery |

Fincra DVA/direct-bank-transfer capabilities remain disabled until the exact account contract and sandbox response payloads are verified against Iwulo's account.

## Provider routing

```env
PAYMENT_PROVIDER=auto
PAYMENT_PROVIDER_ORDER=monnify,fincra,paystack
PAYMENT_PROVIDER_FAILURE_THRESHOLD=3
PAYMENT_PROVIDER_COOLDOWN_SECONDS=300
```

The order is an operational preference, not a permanent statement that one provider is always cheaper. Actual contracted pricing should drive future cost-aware routing.

## Live-release checklist

- complete provider KYC/business verification;
- store credentials in the deployment platform's encrypted secret store;
- use distinct live and sandbox credentials;
- configure the provider webhook URL and webhook secret;
- validate signatures using an actual sandbox webhook;
- validate server-to-server payment requery;
- test exact-amount and wrong-amount callbacks;
- test duplicate webhook delivery;
- test provider timeout after request dispatch;
- test circuit breaker on NEW references;
- test collection/wallet database rollback;
- verify database backups and restore procedure;
- add provider IP allowlisting/WAF controls at the deployment edge where supported;
- enable infrastructure rate limiting for public collection endpoints;
- review logs to ensure no secrets, BVNs, tokens, or full sensitive payment data are emitted.

## Security review rule

Any future feature that creates or changes a money-moving path must answer these questions before merge:

1. What is the idempotency key/reference?
2. Which provider is locked to it?
3. How is webhook authenticity proven?
4. How is payment status independently verified?
5. How are expected and received amounts compared?
6. Which database operations must be atomic?
7. What happens after a timeout or partial failure?
8. What happens on a duplicate callback?
9. What happens if the user exceeds KYC/transaction limits?
10. How is the event reconciled if automatic fulfillment fails?