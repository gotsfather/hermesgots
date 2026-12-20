---
status: accepted
---

# An account enables Firebase push and the leaderboard

**Amends [ADR 0281](0281-the-registry-link-is-retired.md).** ADR 0281 stopped the old code-link
host claim, the ten-minute check-in loop and the community leaderboard upload, and left Android
Firebase push and the leaderboard for a later flow. This record is that flow: the new app signs in
from Settings after setup, using the deploy's Netlify Identity providers and its invite-only
registration, and the account enables the two things that need a credential — native Firebase push
on Android and the Community leaderboard.

## Decision

- **The new app keeps Identity sign-in in Settings, after setup.** Setup stays without login. A
  signed-out Settings lists an **Account** row that opens the Account page; the page draws one
  button per provider Netlify Identity enables and no signup form. A signed-in account shows its
  picture, name and email with **Sign out** and the orphaned-documents prompt. When Identity has
  no provider, Account is hidden. One account session starts at the app entry, reads Identity on
  load and watches its changes for the whole app.
- **Only approved accounts sign in, through Identity's invite-only registration.** No separate
  email or role allowlist is added on the site; the deploy keeps Identity's registration invite
  only. The existing account resolver and Netlify account functions are reused, with one account
  id and no parallel auth.
- **One account-minted host credential per linked bot profile.** Signing in gives every linked bot
  profile its own credential: the app reads the plugin's stored credential (`GET account`), mints
  a fresh `hostId` and token or rotates an owned host's token through the account function
  (`POST registry?route=host`), and stores it in the profile's private file through the plugin's
  `POST account` route. A host linked while signed in is given one too. A plain app open with an
  existing session mints nothing, so signing out on another device is not undone by opening the app
  here. The credential authorizes only relay push, push dismissal, widget refresh and the
  Community joined-state and report routes; legacy host tokens stay refused with 410.
- **Signing out stops hosts account-wide first.** The app revokes every account host credential
  through `POST registry?route=hosts/revoke`. A refused revoke leaves the account signed in and
  shows the site's refusal. Once revoked, sign-out turns Firebase off and deletes this device's
  registered push record, deletes the stored credential on every linked bot profile, clears the
  Community cache, and logs out of Identity. Leaderboard membership is left unchanged.
- **Firebase is offered only to a signed-in account.** A signed-out Android build offers ntfy
  alone; a signed-in Firebase APK offers Firebase first and ntfy second, and the Notifications
  delivery choice is hidden while one transport is offered. Enabling Firebase gives each linked
  host its credential first, checks the host can relay, and registers this device with the account.
  On sign-out the host revocation stops the relay. Browser Web Push and ntfy keep working signed
  out.
- **Community lives in Settings only while signed in and starts off.** Signing in gives no consent
  to report; joining is an explicit switch on the Community page, with the sharing notes shown
  while off. While joined the page shows the name row, today's, 7-day and 30-day totals, the
  proved GitHub-name row when it differs, and the board link; the name edit saves through the
  board's `POST name` route and shows the board's refusal beside the row. Each host's periodic
  Community pass checks the joined state and sends changed counts only after the site accepts
  them, keeping the last-sent hash; the legacy check-in loop stays retired.

## Considered options

- **Restore the old code-link host claim and check-in loop.** Rejected: the code link is retired
  (ADR 0281), and a host credential minted by the signed-in account is scoped to the two features
  that need it without bringing back bot publishing or the inbox.
- **Keep one host credential for every profile on a host.** Rejected: each profile owns its own
  report record, and the board sums one report per host, so a shared credential would overwrite
  another profile's report.
- **Join the leaderboard automatically on sign-in, or leave it on sign-out.** Rejected: signing in
  is not a consent screen, and the account's choice belongs on the board until changed there.
- **Offer Firebase while signed out and fall back silently.** Rejected: the relay authenticates
  with the account's host credential, so a signed-out install has no host relay to use; ntfy is
  the signed-out Android transport.

## Consequences

- The site's Identity registration must stay invite-only; open registration would let any Identity
  account mint host credentials.
- Signing out on one device stops host relay and reporting for the whole account until a device
  signs in again; a refused revoke while offline leaves the account signed in and shows why.
- Firebase still needs a Firebase APK config and `FIREBASE_SERVICE_ACCOUNT` on the Netlify site.
- The legacy code link, host tokens and check-in loop stay gone; the deprecated app is untouched.
