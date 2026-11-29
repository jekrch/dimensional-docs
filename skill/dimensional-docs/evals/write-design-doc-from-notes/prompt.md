---
tags: [dimensional-docs]
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

can you write up a design doc for our webhook retry system as a dimensional doc? save it as webhook-retries.md. here's what we've got: failed deliveries retry with exponential backoff starting at 30s, doubling each time, capped at 6 hours between attempts, max 15 attempts over about 3 days. we add up to 20% jitter. a 410 Gone from the receiver stops retries immediately and disables the endpoint. 429s honour Retry-After if it's under 6h. after the last failure the event goes to a dead letter table (webhook_dlq) that customers can replay from the dashboard for 30 days. retries run on the delivery-worker pool, separate from first attempts so a backlog of retries can't delay fresh events. open question: whether to let customers configure the max attempts per endpoint. the retry scheduler is in src/webhooks/schedule.ts, function nextAttemptAt.
