---
type: llm
focus: trace
weight: 1
---

webhook-retries.md states all of: 30s first retry, doubling, 6 hour cap between attempts, 15 attempts, 20% jitter, 410 stops retries and disables the endpoint, 429 honours Retry-After under 6 hours, the webhook_dlq table, 30 days of replay from the dashboard, retries on a separate delivery-worker pool, and the open question about per-endpoint max attempts.
