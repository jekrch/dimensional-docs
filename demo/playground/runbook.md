---
dimensional: 0.5
layers: procedure
---

# Rotate a leaked API key

Runbook · Layers: steps · with reasons · troubleshooting

What to do in the first hour after an API key turns up somewhere it shouldn't: a public repo, a log, a chat. Written in the authoring form: each `:::` block is a layer, and Published shows what GitHub would fold.

## Revoke the key before anything else

Open Settings → API keys, find the key by its last four characters, and press Revoke. Calls made with it fail from that moment.

::: with reasons
Revoking first stops the damage while you work out what happened. A copy of a key in a public repo is usually found by scanners within minutes, so time spent investigating while it still works is time someone else may be using it.
:::

::: troubleshooting
If Revoke is greyed out, the key belongs to another team's project: ask an owner of that project, or an organisation admin, who can revoke any key. If you can't tell which key leaked, revoke every key the leaked file could have held; reissuing one costs less than leaving the leaked one live.
:::

## Issue a new key and deploy it

Create a key with the same scopes, store it in the secret manager under the old name, and redeploy each service that reads it. Services pick up the new value on restart.

::: with reasons
Keeping the secret's name means no service's configuration changes, only its value, so the deploy is a restart rather than a release. Matching the scopes exactly avoids a second incident where a service fails because its new key can do less.
:::

::: troubleshooting
A service still failing after restart is usually reading a cached copy: check for a sidecar or init container that copies secrets at start, and restart that too. Errors that say "insufficient scope" mean the new key is missing a scope; compare the two keys' scope lists on the API keys page.
:::

## Check what the key was used for

Download the audit log for the key's last 30 days and look for calls from addresses you don't recognise. If there are any, open a security incident and attach the log.

::: with reasons
The audit log is the only record of what someone else did with the key. Thirty days covers the usual gap between a key leaking and anyone noticing.
:::
