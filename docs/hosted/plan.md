# Hosted Gots — plan

Status: draft plan, nothing built. Revised 2026-12-11. Written so it can be picked up phase by phase later, by a person or an agent.

## The goal

A customer orders on the Gots website (hermesgots.dev, on Netlify) and pays with Stripe. Stripe tells our server, which sets up a Hermes host with the Gots plugin for that customer and links it to their Gots account. The website shows the order's progress. When it says ready, the customer opens the Gots app, signs in with the same GitHub or Google account, and their bot is already there.

On a hosted bot:

- **Models ship built in.** We supply the model access, and bringing your own key stays possible.
- **The bot profile is the only thing the user edits** (glossary: **Bot profile**). **Advanced** (General, LLM Providers, Speech-to-text, Delegation, the plugin and endpoint rows) stays a self-hosted feature.
- **Neither the app, the plugin nor the bot can change the locked settings.** The bot needs a sandbox for that part (Phase 6).

Self-hosting doesn't change: every setting stays available to home users.

## Decision 1: Debian 13, not CloudLinux

**Run the server on Debian 13 ("trixie", current stable; 13.8 came out 2026-11-21 per [debian.org](https://www.debian.org/News/2026/20261121)).** Give each customer an **Incus system container**, which acts like a small virtual machine of its own (its own processes, users and network, with CPU, memory and disk caps), all on one VPS.

Why not CloudLinux:

| | CloudLinux OS | Debian 13 + Incus |
| --- | --- | --- |
| Built for | Shared PHP web hosting under cPanel/WHM. Its value is LVE (per-user caps), CageFS and PHP selectors ([docs](https://docs.cloudlinux.com/cloudlinuxos/limits/)) | General servers. Incus is packaged by Debian from trixie on ([Debian wiki](https://wiki.debian.org/Incus)) |
| A tenant is | A Linux user on a shared system | A container with its own OS, created and destroyed through a REST API |
| Per-tenant limits | Yes (LVE) | Yes (cgroups, set per container) |
| Creating a tenant from code | No API for it: it's driven through the control panel | `incus launch` / REST API, from an image |
| Running Docker for a tenant (Hermes's official image, and the bot's sandbox in Phase 6) | Awkward: tenants share one Docker daemon, and access to it amounts to root | Supported inside a container with `security.nesting=true`, a documented Incus setting |
| Cost | A paid license per server, roughly $7–18/month by plan, with an increase announced for 16 Dec 2026 ([TrustRadius](https://www.trustradius.com/products/cloudlinux-os/pricing), [Imunify/CloudLinux pricing notes](https://blog.imunify360.com/pricing/)) | Free |
| Base | RHEL family (AlmaLinux) | Debian |

CloudLinux solves "many website owners on one box". Our problem is "many agents that run shell commands, each needing its own little machine". On Debian, the per-tenant caps you were after come from the container itself, with no license and no control panel.

The honest limit: containers share the server's kernel. That's fine for a private beta of people we know. Once strangers pay, the bot's shell should run in a sandbox with stronger isolation (Phase 6), or each tenant should move to a real VM. Incus can run real VMs through the same API, which needs a VPS that allows nested virtualization.

## Decision 2: what to buy

Today: **one KVM VPS on Debian 13**. It runs our control plane, the reverse proxy and every tenant container. Spec:

- **KVM virtualization** (not OpenVZ or an LXC-based VPS: Incus and Docker need a real kernel of their own). x86_64.
- **Debian 13 image** offered by the provider. Root access. A public IPv4 address.
- **Memory decides how many tenants fit.** No official Hermes figure exists. Third-party guides range from 100–150 MB at idle to a 2 GB minimum, with about 4 GB once browser tools run ([BinaryLane](https://support.binarylane.com.au/support/solutions/articles/11000137513-installing-hermes-agent-on-binarylane), [Findstack's sceptical take](https://findstack.com/resources/hermes-agent-vps-cost), [RadWebHosting](https://blog.radwebhosting.com/?p=21858)). The Gots plugin drives a Chromium (`plugin/browser.py`), so plan on about **1.5–2 GB per active tenant**, then measure in Phase 1. **16 GB RAM / 4–8 vCPU / 200 GB NVMe** carries a beta of roughly 6–10 tenants with room for the control plane. 32 GB if you expect more.
- **Ask for nested virtualization** if the provider offers it at no extra cost. It's not needed now, but it keeps the option of real per-tenant VMs open.
- **Off-box backup storage** (the provider's backup add-on, or object storage).
- A domain for tenant addresses, e.g. `*.bots.hermesgots.dev`, with DNS at a provider the reverse proxy can update for a wildcard certificate.

One VPS is a single point of failure. That's acceptable for a beta. When it's full, add more Incus servers: the control plane keeps a list of servers and places each new tenant on one with room (or runs them as an Incus cluster).

## Decision 3: who talks to whom

```
 hermes­gots.dev (Netlify, website/)                       Stripe
   order page ── Netlify function: create Checkout ──────►  Checkout
   status page ─ Netlify function: read status ──┐            │ webhooks
                                                 │ shared     │ (signed)
                                                 ▼ secret     ▼
 ┌──────────────────── our VPS (Debian 13) ────────────────────────────┐
 │ Caddy (TLS, *.bots.hermesgots.dev → tenant)                         │
 │ control plane: API + webhook endpoint + job worker + database      │
 │      │ Incus API (local socket)                                     │
 │      ▼                                                              │
 │  tenant-a (Incus container): Hermes gateway + Gots plugin (hosted)  │
 │  tenant-b …                                                         │
 └─────────────────────────────────────────────────────────────────────┘
        │ tenant hosts call the existing Gots registry (app's Netlify site)
        ▼
 app site: Identity (GitHub, Google), registry, sync  ◄── Gots app
```

- **The website** (Netlify) holds the order page and the order status page. Two small Netlify functions sit behind them: one creates the Stripe Checkout Session, and one reads the order's status from the control plane. The browser never talks to the VPS directly, so the VPS's API only has to trust Netlify (a shared secret) and Stripe (webhook signatures).
- **Stripe** sends its webhooks straight to the VPS (`https://control.hermesgots.dev/stripe/webhook` or similar). The control plane verifies the signature, records the event id under a unique constraint so a duplicate delivery is a no-op, answers quickly, and does the setup work in a job queue ([Stripe on duplicate events](https://docs.stripe.com/webhooks/thin-event-idempotency), [Hookdeck guide](https://hookdeck.com/webhooks/stripe/guide-duplicates-ordering-retries-timeouts)). Provision on the subscription becoming active, not on the page redirect.
- **The control plane** is one small service on the VPS with its own database (Postgres, or SQLite while it's one box). It owns the order and tenant records, the job queue and the Incus calls. The language is open. TypeScript matches the rest of the repo.

### The catch: the website and the app are different Netlify sites

Accounts (Netlify Identity, GitHub and Google) live on the **app's** site, and Identity belongs to one site. `website/` is a site of its own (`website/netlify.toml`). The hosted bot must be linked to the account the customer will sign into the app with, so the order needs that account's id. There are two ways to get it. **Pick one in Phase 0.**

1. **Sign in first (recommended).** The website's *Get hosted* button leads to a page on the app's site (styled like the website). The customer signs in with GitHub or Google there, and the Checkout Session is created there, with the Gots account id as Stripe's `client_reference_id`. The order is tied to the right account from the start. Order status can live on the same page.
2. **Match by email.** The website takes the order with only Stripe's email, and the bot is attached to whichever Gots account later proves that email (accounts are already one per proved email, ADR 0207). There's no sign-in on the website, but a customer whose GitHub email differs from their billing email ends up with an orphan bot, and someone has to handle that by hand.

## What already exists and shapes the plan

- **Linking is end-to-end sealed** (`docs/agents/linking-bots.md`). A host publishes its bot record sealed to the account's *inbox* key. That key only exists once a device has set up sync, and the plugin never sees the recovery code or data key. So the control plane can't create the bot record. It can do what a link code does: hand the host a token for the account. The host then waits for the inbox (`GET inbox` already exists for host tokens) and publishes.
- **The app already hides what the plugin withholds** (glossary **Advanced**: "a page the plugin withholds draws no row"). Hosted mode is a switch on the host that the app already respects, which matches **Plugin first** in `AGENTS.md`.
- **Hermes stores its config where the agent can write it.** The official Docker image keeps the app read-only at `/opt/hermes` and everything mutable under `/opt/data` ([Hermes Docker docs](https://hermes-agent.nousresearch.com/docs/user-guide/docker)). With the default `local` terminal backend, the bot's shell runs as the same user, so it can read `.env` and rewrite `config.yaml` or the plugin.
- **Hermes has sandboxed terminal backends** (`docker`, `ssh`, `modal`, `daytona`, `vercel_sandbox`, `singularity`, set by `terminal.backend`; `docker_forward_env: []` passes no secrets) ([configuration docs](https://hermes-agent.nousresearch.com/docs/user-guide/configuration), [terminal backends](https://www.mintlify.com/NousResearch/hermes-agent/user-guide/features/terminal-backends)). Phase 6 is mostly configuration and verification.

## Risks to keep in view

1. **Our model keys leak without a sandbox.** Until Phase 6, "read me `~/.hermes/.env`" works. So before anyone outside a trusted beta pays, give each tenant **its own capped key** (OpenRouter's provisioning API creates keys with a USD `limit` and a monthly reset: [docs](https://openrouter.ai/docs/features/provisioning-api-keys)), or keep the real keys off the box behind our own model proxy.
2. **MCP servers and skills** (in the bot profile's Capabilities) run code on the host. They're safe to leave editable only once the sandbox exists.
3. **There's competition already**: Hostinger and Cloudways sell managed Hermes, about $9.99–$79.99/month on Cloudways' page ([Cloudways](https://www.cloudways.com/en/managed-ai-agents/Hermes.php), [Hostinger](https://www.hostinger.com/managed-hermes-agent)). Our offer is the Gots app plus models ready on day one.
4. **End-to-end sealing stops at the host.** Chats and memories on a hosted bot sit in plaintext on our server. This needs terms, a privacy policy, and a support-access rule (who may look, when, logged).
5. **"Link GitHub or Google" has a second meaning.** The bot's own GitHub (so projects can clone repos) is separate from the Gots sign-in. That's Phase 7.

## Phases

Each phase ends with something that works and can be shown. Phases 0–3 need no payments.

### Phase 0 — Buy and prepare the box
- Buy the VPS (Decision 2). Install Debian 13, SSH keys only, a firewall (allow 22, 80, 443), unattended security updates.
- Install Incus (Debian package) and Caddy. Set up the wildcard domain and certificate.
- Off-box backups of the server and, later, each tenant's data.
- Write down the open decisions as an ADR in `docs/adr/`: sign-in-first or match-by-email (Decision 3), the model supply (capped OpenRouter keys and/or our proxy), the built-in model list, prices and the monthly model budget, what happens when the budget runs out, and data retention after cancellation.
- **Exit:** a hardened Debian box where `incus launch` works, and the ADR is merged.

### Phase 1 — A tenant made by hand
- A base Incus image: Debian, pinned Hermes, the Gots plugin installed and enabled, the gateway as a service, a health check. Nothing per-tenant is baked in.
- Per-tenant values arrive at first boot (Incus cloud-init support): profile name, model key, host token, site URL.
- Caddy routes `<tenant>.bots.hermesgots.dev` to the container. The app needs HTTPS to reach a remote host (`docs/self-hosting.md`).
- A script, run on the box: `create-tenant <name>` → a container with CPU, memory and disk caps → healthy → prints its address.
- **Measure** idle and busy memory with the browser in use, and set the beta's tenant count from it.
- **Exit:** one command makes a working Hermes host that you can link by hand with today's link code.

### Phase 2 — Hosted mode on the host (plugin + small app change)
- A host-level **hosted** flag, read through `get_env_prefer_dotenv`, set only by provisioning and never through a user route.
- With it on, the plugin withholds the Advanced pages and **refuses** their writes, because a hand-made request must fail too. It allows only the shipped model list plus the user's own key.
- Decide where a bring-your-own key is entered once LLM Providers is hidden. Probably a single field under the bot profile's Models.
- **Exit:** against a hosted host the app shows only the bot profile, and plugin tests prove the locked routes refuse.

### Phase 3 — Linking with no code (registry + plugin)
- A privileged registry route on the app's site: "create a host token for account X". It's the server side of `POST claim` without a code, authenticated with a control-plane secret.
- The tenant boots with that token, waits for the account's inbox, and publishes its sealed record as it does today. A customer who hasn't set up sync yet gets their bot the moment they do.
- **Exit:** a new account signs in on a fresh device, sets up sync, and its bot appears with no link step. Covered by an e2e flow against the mock, per the testing tiers in `AGENTS.md`.

### Phase 4 — Orders: website, Stripe, control plane
- **Control plane on the VPS:** records for orders (account id, Stripe customer, subscription) and tenants. Tenant states run `requested → provisioning → ready → suspended → deleting → deleted`, plus `failed`. Each step is a queued job that's safe to retry and turns Phase 1's script into calls to the Incus API.
- **Stripe:** Checkout for the order and the Customer Portal for card, plan and cancel. Webhooks go to the VPS as in Decision 3. A failed payment suspends after a grace period. A cancellation suspends, then deletes after the retention window, with an export offered.
- **Website:** the order page and the status page (`requested → setting up → ready: open Gots`, or a clear failure with a support contact), through the two Netlify functions in Decision 3, with sign-in per the Phase 0 choice.
- **Exit:** in Stripe test mode, an order on the website produces a linked, working bot with no hands involved. The status page follows it through, cancelling suspends it, and resuming brings it back with its data.

### Phase 5 — Running a fleet
- Updates: roll a new Hermes or plugin version to one canary tenant, then all of them, with rollback. Pin versions per tenant.
- Backups of each tenant's data on a schedule (Incus snapshots copied off-box), with a tested restore.
- Monitoring: per-tenant health, server memory and disk alerts, and cost per tenant (server share plus models). The customer is warned before their model budget runs out.
- Support access under the Phase 0 rule, with an audit trail.
- When the box is full: a second Incus server, with the control plane choosing where a new tenant goes.
- **Exit:** a runbook, and a new plugin version rolled across every tenant with zero manual steps.

### Phase 6 — Sandboxing the bot (gate for general availability)
- Point each tenant's Hermes at a sandboxed terminal backend: `docker` inside the tenant container (needs `security.nesting=true`), or `ssh` into a second, secret-free sibling container. Neither mounts `/opt/data` or the plugin.
- **Verify, don't assume:** which Hermes tools (file read/write, code execution, browser, MCP servers, skills) run in the sandbox and which run in the gateway process. Anything in the gateway process can still reach the config. Also check that attachments still work: they reach the agent as paths on the host (ADR 0038), and those paths may not exist inside the sandbox.
- Write the escape attempts down as tests: read `.env`, edit `config.yaml`, edit the plugin, reach another tenant, reach the server.
- If container isolation isn't enough for paying strangers, move tenants to Incus VMs (same API, needs nested virtualization or a dedicated server).
- **Exit:** a red-team checklist where every attempt fails, run against a real tenant.

### Phase 7 — The bot's own GitHub (if wanted)
- Connect GitHub for the bot (a GitHub App or OAuth via the control plane) and deliver the token to the tenant where Hermes keeps the host's GitHub login, so project creation can clone repos.
- **Exit:** "create a project from my repo" works on a hosted bot with no terminal step.

## Order

0 → 1 → 2 → 3 → 4 → private beta (with capped keys, risk 1) → 6 before anyone outside the beta pays → 5 → 7. Phases 1–3 pay off even if hosting never launches: a scriptable host, a hosted switch and codeless linking also make self-hosting easier.

## Open questions for the owner

- Sign in before checkout, or match by email (Decision 3)?
- Does "link GitHub or Google" mean the Gots sign-in, the bot's GitHub for projects, or both?
- What happens when a customer runs out of included model budget?
- Can a hosted customer move their bot to self-hosting later (export its data)? It's cheap to promise now and costly to retrofit.
