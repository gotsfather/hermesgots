# Sign in with Google, and one account per email

A person signs in with Google or GitHub, from a button each, and both sign-ins of the same verified
email are the same Gots account: the same sealed vault, the same synced bots, the same linked bots,
the same leaderboard standing. A Google account joins the public leaderboard and appears there.

## Goals

- **G1** Gots offers Google sign-in beside GitHub, in the setup wizard, in Settings and in the
  Android app, each button present only where Identity has that provider enabled.
- **G2** Two sign-ins with the same email resolve to one account id, so every document, vault, bot
  link and leaderboard record is shared between them.
- **G3** A Google account can join the leaderboard and is named there by a handle Gots mints, which
  the person can change in Settings.

## Non-goals

- Renaming an account that joined with GitHub: its board name stays its GitHub login.
- Showing the provider on the board, in Settings or in the account card.
- Email and password as a Gots sign-in: Google and GitHub are the only providers offered.

## Change map

| Layer | Status | Goals | Tested at |
|---|---|---|---|
| identity resolution — `netlify/lib/identity.ts`, `netlify/lib/accounts.ts` | new | G2 | `scripts/test-accounts.mjs` over a fake registry store |
| HTTP API — `netlify/functions/account.mts` (new), `netlify/functions/community.mts` | new, changed | G2, G3 | `scripts/test-accounts.mjs`, `scripts/test-community.mjs` |
| sync API — `netlify/functions/sync.mts`, `registry.mts`, `share.mts`, `share-sweep.mts` | affected | G2 | the resolver's own test |
| app client — `src/lib/account.ts`, `native-account.ts`, `sync.ts` | changed | G1, G2 | `scripts/test-account-settings.tsx` |
| UI — `src/routes/setup.tsx`, `src/components/account-settings.tsx`, `community-settings.tsx`, `src/lib/setup-copy.ts`, `public/auth/native.html` | changed | G1, G3 | `scripts/test-account-settings.tsx` |
| leaderboard — `netlify/lib/community.ts`, `website/src/lib/board.ts`, `website/src/lib/render.ts` | changed | G3 | `scripts/test-community.mjs` |

## Flows

### F1: a returning GitHub account signs in with Google (changed). Test: "one email, one account"
```mermaid
sequenceDiagram
  actor User
  participant App as app client
  participant Id as Netlify Identity
  participant Api as HTTP API
  participant Reg as identity resolution
  User->>App: Sign in with Google
  App->>Id: oauthLogin("google")
  Id-->>App: user (id, email, provider google)
  rect rgb(255, 245, 200)
  App->>Api: GET account?route=owner
  Api->>Reg: resolve(email, this identity id)
  Reg-->>Api: the id the email already owns
  end
  Api-->>App: { owner }
  App->>Api: GET sync?doc=vault (as that owner)
  Api-->>App: the sealed vault written by the GitHub sign-in
```

### F2: a Google account joins the leaderboard (new). Test: "a Google account joins under a minted name"
```mermaid
sequenceDiagram
  actor User
  participant App as app client
  participant Api as HTTP API
  participant Board as leaderboard
  User->>App: Join the leaderboard
  App->>Api: POST community?route=join
  rect rgb(255, 245, 200)
  Api->>Board: join from a Google sign-in, no handle given
  Board->>Board: mint @gots-xxxxxx, record via: google
  end
  Api-->>App: { joined: true, login: "gots-xxxxxx", totals }
```

### F3: that person renames the handle (new). Test: "a rename takes a name no GitHub account holds"
```mermaid
sequenceDiagram
  actor User
  participant App as app client
  participant Api as HTTP API
  participant Board as leaderboard
  User->>App: type a new name in Settings > Community
  App->>Api: POST community?route=name { login }
  rect rgb(255, 245, 200)
  Api->>Board: check the name is free, move the record
  end
  Api-->>App: { joined: true, login: "tj", totals }
```

## Steps

1. **Account resolution.** Prepares: 2. After: none. Layers: identity resolution, HTTP API, app
   client, sync API. Check: `scripts/test-accounts.mjs` — one email from two identity ids resolves to
   one account; an identity whose id already owns a vault keeps its own id; two emails stay apart;
   an identity with no email resolves to itself.
2. **Two sign-in buttons.** Goals: G1. After: 1. Layers: UI, app client. Check: the
   account-settings component test draws one button per enabled provider and none where Identity is
   unavailable.
3. **The leaderboard takes a Google account.** Goals: G3. After: 1. Layers: HTTP API, leaderboard,
   UI. Check: `scripts/test-community.mjs` — a Google sign-in joins under a minted name and is shown
   with a letter avatar; a rename to a free name lands and to a GitHub-held name is refused.
4. **The decision written down.** Goals: G1, G2, G3. After: 1, 2, 3. Layers: docs. Check:
   `docs/adr/0207-*`, `docs/agents/sync.md` and `docs/agents/community.md` describe what the code
   does; no test.

## Decisions

- **The merge is a mapping from the email's digest to the first identity that proved it, kept in the
  private `gots-registry` store.** Made by the agent, because the alternative — deriving the account
  id from the email — changes every existing id, and with it each sealed document's associated data,
  which no surviving client could open.
- **A Google account is named by a minted handle it can change.** Made by the user (Q1), because
  Gots' own rule leaves no name to borrow from Google, and a minted name keeps the one-tap join.
- **A rename may not take a name a GitHub account already holds.** Made by the agent, because the
  board's names are otherwise unverifiable, and a GitHub login is someone's.
- **A GitHub sign-in whose email Identity doesn't give stays its own account.** Made by the agent,
  because merging on an email nobody proved would hand one person's documents to another.
- **A sign-in that already owns a sealed vault keeps its id, even if the email's mapping names
  another.** Made by the agent, so an account that predates the merge never loses its documents to a
  first Google sign-in.
- **Both buttons carry a neutral icon.** Made by the agent, per the repository's rule that assets are
  original or properly licensed.
- **The board draws a letter for a minted name.** Made by the agent, because `github.com/<name>.png`
  is no picture of a Google account.

## Risks

- The Google provider has to be enabled in the Netlify Identity dashboard, which no change to this
  repository can do; until it is, Identity reports no Google provider and only GitHub's button shows.
- Merging trusts the provider's email. Identity's own `confirmed_at` gates it, so an unconfirmed
  sign-in merges with nothing.
- A Google sign-in that reaches an existing account still needs that account's recovery code or
  passkey to open its vault; the merge shares documents, not keys.
- `/community`'s board is public and cached for five minutes; a new member or a rename shows there
  after that.

## Not now

- Renaming a GitHub account's board name, from the arena's not-now list.
- Whether a Google account should be able to sign in with email and password, from grilling.
