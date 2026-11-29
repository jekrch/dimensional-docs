---
dimensional: 0.5
layers: explain
---

# Webhook retries

Guide · Layers: overview · explanation · reference

How a made-up service delivers webhooks when your endpoint fails, and what your endpoint should do about it.

## Failed deliveries retry for up to a day

A delivery that fails is retried after 30 seconds, then after twice as long each time, until the gap reaches six hours. After 24 hours it stops and marks the event failed.

<details>
<summary>Explanation</summary>

> <br>
>
> Doubling the gap retries quickly after a brief blip and backs off through a long outage, so a receiver that comes back isn't flooded the moment it recovers. The six-hour cap keeps the gap from outgrowing the day: uncapped, the thirteenth retry would wait more than a day. Each gap also gets up to 10% random jitter, so receivers that failed together aren't all retried in the same second.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> | Setting | Value |
> |---|---|
> | First retry | 30 seconds after the failure |
> | Growth | each gap twice the last, ±10% jitter |
> | Longest gap | 6 hours |
> | Gives up | 24 hours after the first attempt, 12 retries in all |
>
> <br>

</details>

## A 2xx within ten seconds counts as delivered

Your endpoint has ten seconds to answer. Any 2xx status counts as delivered. Anything else, including a timeout or a refused connection, is a failure, and every failure but a 410 is retried.

<details>
<summary>Explanation</summary>

> <br>
>
> Answer first and work later: store the event, return 200, then process it. A handler that does slow work before it answers will time out under load, and every timeout brings the same event back. Redirects aren't followed, so a 301 to a new address counts as a failure; change the endpoint instead. A 410 Gone is the one failure that isn't retried, because it tells the service to disable the endpoint.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> | Answer | Outcome |
> |---|---|
> | 2xx within 10 s | delivered |
> | 3xx | failure, retried (redirects aren't followed) |
> | 410 | endpoint disabled, no more retries |
> | other 4xx or 5xx | failure, retried |
> | no answer in 10 s | failure, retried |
>
> <br>

</details>

## Retries can repeat an event, so handle each once

If your answer is lost on the way back, a retry brings an event you've already handled. Every delivery carries the event's id: keep the ids you've handled and skip repeats.

<details>
<summary>Explanation</summary>

> <br>
>
> The service can't tell an endpoint that never got the event from one whose 200 was lost to a dropped connection, so it sends again. Delivery is at least once, never exactly once. Recording the id in the same transaction as the event's effect makes the handler safe to repeat: a second delivery finds the id and does nothing. Keep ids for at least the 24-hour retry window; a week leaves room for resends.
>
> <br>

</details>

<details>
<summary>Reference</summary>

> <br>
>
> Each delivery's headers:
>
> ```http
> POST /hooks HTTP/1.1
> Webhook-Id: evt_2Jx9Qk
> Webhook-Attempt: 3
> ```
>
> Recording the id, in Postgres:
>
> ```sql
> INSERT INTO handled (event_id) VALUES ($1)
> ON CONFLICT DO NOTHING RETURNING event_id;
> -- no row back: a repeat, so skip it
> ```
>
> <br>

</details>
