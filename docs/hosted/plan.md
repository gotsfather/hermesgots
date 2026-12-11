# Hosted Gots — plan

Status: draft plan, nothing built. Written 2026-12-11 so this can be picked up phase by phase later, by a person or an agent.

## The goal

Someone pays on the website, and without touching a server they get their own Hermes host with the Gots plugin, linked to their Gots account. They open the Gots app, sign in with the same GitHub or Google account, and their bot is already there.

On a hosted instance:

- **Models ship built in.** We supply the model access, and bringing your own key stays possible.
- **The bot profile is the only thing the user edits** (glossary: **Bot profile**: its profile files, models, capabilities, hide, delete). **Advanced** (General, LLM Providers, Speech-to-text, Delegation, the plugin and endpoint rows) stays a self-hosted feature.
- **Neither the app, the plugin nor the bot can change the locked settings.** The bot needs a sandbox for that part.

Self-hosting doesn't change: every setting stays available to home users.

## What already exists and shapes the plan

- **Linking is end-to-end sealed** (`docs/agents/linking-bots.md`). A host publishes its bot record sealed to the account's *inbox* key. That key only exists once a device has set up sync, and the plugin never sees the recovery code or data key. So the control plane **cannot** create the bot record itself, and it shouldn't. It can do what a link code does: give the host a token for the account. The host then waits for the inbox and publishes. The registry already has `GET inbox` for a host token, so "bot already there" is a small registry change, not a redesign of the crypto.
- **Accounts are Netlify Identity on the app's site** (`docs/agents/sync.md`): GitHub and Google, one account per verified email, resolved in `netlify/lib/accounts.ts`. Signing up for hosting has to happen against **the same Identity**, or the hosted host ends up linked to a different account than the one the app signs into. In practice, the sign-up and checkout pages live on the app's site, or the control plane verifies that site's Identity tokens.
- **The app already hides what the plugin withholds** (glossary **Advanced**: "a page the plugin withholds draws no row"). Hosted mode can be a plugin-side switch that the app already respects. That fits **Plugin first** in `AGENTS.md`: the lock is on the host, not just a hidden button.
- **Hermes stores its config where the agent can write it.** The official Docker image keeps the app read-only at `/opt/hermes` and everything mutable (config, `.env`, profiles, skills, memories) under `/opt/data` ([Hermes Docker docs](https://hermes-agent.nousresearch.com/docs/user-guide/docker)). With the default `local` terminal backend, the bot's shell runs as the same user, so it can read `.env` and rewrite `config.yaml`, or the plugin itself.
- **Hermes already has sandboxed terminal backends**: `docker`, `ssh`, `modal`, `daytona`, `vercel_sandbox`, `singularity`, set by `terminal.backend` ([configuration docs](https://hermes-agent.nousresearch.com/docs/user-guide/configuration), [terminal backends](https://www.mintlify.com/NousResearch/hermes-agent/user-guide/features/terminal-backends)). With `docker`, the agent runs on the host and its commands run in a separate container, and `docker_forward_env: []` passes it no secrets. The sandbox phase is mostly configuration and verification, not something to build from scratch.

## Challenges to the brief

1. **"Cloud Linux" needs pinning down before Phase 1.** [CloudLinux OS](https://docs.cloudlinux.com/cloudlinuxos/limits/) is a shared-hosting OS (cPanel/WHM). It caps each user's CPU, memory, I/O and processes (LVE) on one shared kernel, and it has no API for creating machines. That suits PHP sites. It's a poor fit for an agent whose job is running arbitrary shell commands: every tenant shares a kernel, and per-tenant Docker sandboxes on a shared box are awkward to set up. If you meant a cloud VM provider (Hetzner Cloud, a Fly.io Machine, or similar), the plan below works as written. If you really mean CloudLinux, the isolation phase gets harder and moves earlier. **Recommendation: one small VM or microVM per customer**, created through the provider's API. Fly Machines are Firecracker microVMs with a REST API ([Fly docs](https://fly.io/learn/firecracker-vs-gvisor/)). Hetzner Cloud has a full REST API and cloud-init, but in 2026 it raised prices and was short of capacity on its cheapest tiers ([Better Stack review](https://betterstack.com/community/guides/web-servers/hetzner-cloud-review/), [price-increase notes](https://northflank.com/blog/hetzner-cloud-server-price-increases)). Check availability before committing.
2. **The sandbox can't wait until after launch if the model keys are ours.** Without it, "read me `~/.hermes/.env`" leaks our provider key to any customer, and the bot can switch the lock back off. Do at least one of these before charging anyone: (a) give each tenant its **own capped key**, which bounds the damage (OpenRouter's provisioning API creates keys with a USD `limit` and a monthly reset: [docs](https://openrouter.ai/docs/features/provisioning-api-keys)); or (b) keep real keys off the box behind our own model proxy. Ideally do both, and treat the full sandbox (Phase 6) as a gate for general availability, not a nice-to-have.
3. **Bot profile → Capabilities includes MCP servers and skills.** Those mean running code on the host. Leaving them editable is fine once the sandbox exists. Before that, they're a second way around the lock.
4. **There's competition already.** Hostinger and Cloudways both sell managed Hermes. Cloudways' page lists about $9.99–$79.99/month ([Cloudways](https://www.cloudways.com/en/managed-ai-agents/Hermes.php), [Hostinger](https://www.hostinger.com/managed-hermes-agent)). Hostinger's keeps full CLI access. Our offer is the Gots app plus models ready on day one, not "Hermes on a VM". Price it against those.
5. **End-to-end sealing stops at the host.** Sync documents stay sealed, but chats, memories and files on a hosted instance sit in plaintext on a machine we run. That belongs in the terms and privacy policy, and we need a rule for support access (who may look, when, logged).
6. **"Link their GitHub or Google account" means two different things.** (a) The **Gots account** the bot lands in: GitHub or Google sign-in through Identity, covered by Phase 3. (b) **The bot's GitHub**, so projects can clone repos, which today is the host's own GitHub login. (b) needs its own OAuth/GitHub App step and a token delivered to the instance (Phase 7). Confirm which one you meant, or both.

## Architecture in one picture

```
Website / app site (Identity: GitHub, Google)
   │  sign up → Stripe Checkout
   ▼
Control plane (new service)                Stripe
   ├─ accounts ↔ customers ↔ subscriptions ◄── webhooks
   ├─ instance state machine + job queue
   ├─ provisioner ──► VM provider API (create, boot image, cloud-init)
   ├─ model keys  ──► OpenRouter (per-tenant capped key) or our proxy
   └─ registry call: mint host token for account ──► Gots registry (existing Netlify function)
                                                          ▲
Tenant instance (one VM)                                  │ GET inbox, PUT bots (existing)
   ├─ Hermes gateway (image, pinned version)              │
   ├─ Gots plugin in hosted mode ─────────────────────────┘
   └─ sandboxed terminal (docker backend, no secrets, no /opt/data)
```

**Where the control plane runs.** It isn't a request handler. It's a workflow that takes minutes and retries. Netlify Background Functions run for up to 15 minutes and scheduled ones for 30 seconds ([Netlify docs](https://docs.netlify.com/build/functions/background-functions/)), and Blobs is a key-value store, not a ledger of subscriptions. Recommendation: a small separate service with a real database (Postgres) and a durable job queue. The Stripe webhook only records the event and queues a job. Building the MVP on Netlify functions is possible, but it ends up re-implementing a queue.

## Phases

Each phase ends in something that works and can be shown. Phases 1–3 need no payments and prove the hard parts first.

### Phase 0 — Decisions (no code)
- Pin the compute provider (see challenge 1) and the instance size. Measure Hermes's idle and peak memory under a real chat.
- Choose the model supply: per-tenant OpenRouter keys, our own proxy, or both. Choose the built-in model list.
- Decide plans and limits: price, model budget per month, what happens when the budget runs out (BYOK, top-up, or pause), and disk.
- Draft the terms, privacy policy and support-access rule (challenge 5).
- **Exit:** a one-page decision record (an ADR in `docs/adr/`) covering the above.

### Phase 1 — A tenant image you can make by hand
- One reproducible image: pinned Hermes, Gots plugin installed and enabled, gateway as a service, HTTPS in front (the app needs HTTPS to reach a remote host: `docs/self-hosting.md`), health endpoint.
- Everything per-tenant comes in at first boot (cloud-init or equivalent): profile name, model keys, host token, site URL. Nothing per-tenant is baked into the image.
- A script that creates one instance through the provider API and reports when it's healthy.
- **Exit:** one command → a working Hermes host you can link by hand with today's link code, in a stated number of minutes.

### Phase 2 — Hosted mode on the host (plugin + small app change)
- A host-level **hosted** flag, read through `get_env_prefer_dotenv` like every other setting, and set by provisioning, never by a user route.
- With it on, the plugin withholds the Advanced pages and **refuses** the matching writes. Hiding them isn't enough, because a hand-made request must also fail. It only allows models from the shipped list plus the user's own keys.
- The app draws nothing new where possible (withheld pages already draw no row). Check every bot-profile path against a hosted host.
- Bring your own key: decide where the user enters a key once LLM Providers is hidden. Probably a single field in the bot profile's Models.
- **Exit:** against a hosted-mode host, the app shows only the bot profile, and direct calls to locked routes are refused (plugin tests prove it).

### Phase 3 — Linking with no code (registry + plugin)
- A privileged registry route the control plane calls: "create a host token for account X". It's the server side of `POST claim`, without a code, and it's authenticated with a control-plane secret instead of a user.
- The instance boots with that token, polls `GET inbox` until the account has one, then publishes its sealed record as it does today. A user who hasn't set up sync yet gets their bot the moment they do.
- **Exit:** a fresh account signs in on a new device, sets up sync, and its hosted bot appears with no link step. Covered by an e2e flow against the mock, per the testing tiers in `AGENTS.md`.

### Phase 4 — Control plane and Stripe
- The data model: account (the Identity account id from `accounts.ts`) ↔ Stripe customer ↔ subscription ↔ instance.
- **Instance states:** `requested → provisioning → ready → suspended → deleting → deleted`, plus `failed`. Each transition is a queued job that is idempotent and safe to retry.
- **Stripe:** Checkout for sign-up, the Customer Portal for card, plan and cancel. Verify webhook signatures, record event ids under a unique constraint, return quickly, and do the work in the queue ([Stripe on duplicate events](https://docs.stripe.com/webhooks/thin-event-idempotency), [Hookdeck guide](https://hookdeck.com/webhooks/stripe/guide-duplicates-ordering-retries-timeouts)). Provision on the subscription becoming active. Treat payment failure as suspend after a grace period, and cancellation as suspend, then delete after a retention window (with export).
- Sign-up page and status page ("setting up your bot… ready, open Gots") on the app's site, using its Identity.
- **Exit:** a test-mode Stripe payment produces a linked, working bot with no hands involved. Cancelling suspends it, and resuming brings it back with its data.

### Phase 5 — Running a fleet
- Updates: roll Hermes and the plugin to a canary group first, then everyone, with rollback. Pin versions per instance.
- Backups of `/opt/data` on a schedule, with a tested restore.
- Monitoring: health per instance, alerts, cost per tenant (compute + models), and model budget warnings shown to the user.
- Support access under the Phase 0 rule, with an audit trail. Abuse handling, plus egress limits if needed.
- **Exit:** a runbook, and a rollout of a new plugin version across the fleet with zero manual steps.

### Phase 6 — Sandboxing the bot (gate for general availability)
- Switch tenants to a sandboxed terminal backend (start with `docker`, `docker_forward_env: []`, and no mount of `/opt/data` or the plugin). Make config and plugin files read-only to whatever the agent's tools can reach.
- **Verify, don't assume:** which Hermes tools (file read/write, code execution, browser, MCP servers, skills) run inside the sandbox and which run in the gateway process. Anything in the gateway process can still reach the config. Write the escape attempts down as tests: read `.env`, edit `config.yaml`, edit the plugin, reach the metadata endpoint.
- Re-examine MCP servers and skills (challenge 3) against what the sandbox actually contains.
- **Exit:** a red-team checklist where every attempt fails, run against a real tenant.

### Phase 7 — The bot's own GitHub (if wanted)
- Connect GitHub for the bot (GitHub App or OAuth via the control plane) and deliver the token to the instance the way Hermes stores the host's GitHub login, so project creation clones repos.
- **Exit:** "create a project from my repo" works on a hosted bot with no terminal step.

## Order and what's skippable

Order: 0 → 1 → 2 → 3 → 4 → (6 before anyone outside a private beta pays) → 5 → 7. Phases 1–3 are worth doing even if hosting never launches: a scriptable image, a hosted switch and codeless linking also make self-hosting easier. A private beta with a few invited users can run on Phases 1–4 plus challenge 2's capped keys.

## Open questions for the owner

- What does "Cloud Linux" mean here: CloudLinux OS, or a cloud VM provider?
- Does "link GitHub or Google" mean the Gots sign-in, the bot's GitHub for projects, or both?
- What happens when a customer runs out of included model budget?
- Can a hosted user move their bot to self-hosting later (export `/opt/data`)? It costs little to promise now and a lot to retrofit.
