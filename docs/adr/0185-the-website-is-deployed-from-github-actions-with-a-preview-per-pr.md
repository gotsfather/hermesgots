# The website is built and deployed from GitHub Actions, and a pull request gets a preview

The website was the repo's one site Netlify still built from a Git push: a merge to `main` touching
`website/**` was a Netlify build, which on this plan is a production deploy — 15 credits, and the one
call a team out of credits is refused (ADR 0003's pricing paragraph applies to every site on the
account). The refusal landed in Netlify's build log, where nothing in CI ever read it, because the
website's only GitHub gate was the pull request's build job and Netlify's own state never showed up
on GitHub. So a merge could silently stop shipping the site, and only someone reading the Netlify
dashboard would know. Two builders for one site would race anyway, which is why the app's site gave
its Git builds up first (ADR 0003).

**The website deploys the way the app does.** `.github/workflows/deploy-website.yml` starts on a merge
touching `website/**`, calls the Tests workflow as its gate — narrowed to the website area
(`areas: website` in the call, so a website merge never carries the app's gates) — and deploys the
`website/dist` that run built (uploaded as an artifact `website-dist`, downloaded again rather than
rebuilt) as an unpublished Netlify alias deploy (`--alias candidate`) at
`candidate--<site>.netlify.app`. Nothing publishes from a merge.

**Publication is by hand, in Netlify's UI, and this is where the website differs from the app.**
ADR 0003 rejected promoting a candidate by hand because of how Netlify Identity signs a user in: the
identity service mints its OAuth `state` with a `site_url` that follows the deploy it serves, so a
promoted branch deploy returns sign-in to its own URL and production stays signed out. That finding
is about sites that sign in through Netlify Identity, and the app does — the website never touches
it: its only Netlify-side machinery is the waitlist form and the leaderboard's reads of the app
site's function, and its source calls no Identity at all. So publishing the candidate from the site's
deploys page is valid here in a way it never was for the app: it publishes an existing deploy, which
creates no new deploy and costs no credits, and the published deploy serves the site's primary URL.
No `promote` input and no publish job exist in the workflow — one promotion path, not two.

**A pull request gets a preview.** The workflow also runs on `pull_request` events touching
`website/**`, builds its own copy and deploys it aliased `deploy-preview-<PR number>` — the same
subdomain shape Netlify's own deploy previews use — and posts the URL on the PR, updating that one
comment in place on every push. Alias deploys are free, and the CLI's own docs record that `--alias`
"doesn't create a branch deploy", so a preview per pull request spends nothing and carries no
branch-deploy plan limit. The preview is not gated: its gate is the PR's standard Tests run, which
runs beside it — an artifact cannot cross workflow runs, so the preview builds its own copy, which is
already how `storybook.yml`'s builds on the app's site work. A merge deploys the gated build, which
is the one a human can publish — for the preview, nothing ever needs to be "what passed", because
nothing moves production until someone publishes a merge's candidate.

The Netlify side keeps what it cannot keep from the repo side, and little of it is manual: the website
site's Git builds have to be stopped, so this repo is its only builder (as for the app, ADR 0003), and
the site id is its own site's, so a new secret `NETLIFY_WEBSITE_SITE_ID` exists beside the
`NETLIFY_AUTH_TOKEN` the deploy reuses. The site's build-time environment moves into the repository
instead: the leaderboard's `PUBLIC_COMMUNITY_URL` — the app deployment's base URL — becomes a
repository variable of that name, fed to every build the workflows make, and no URL is baked into the
site's source.

## Considered options

- **Deploy with `--prod` on every merge.** Rejected: the shape ADR 0003 rejected for the app is more,
  not less, wrong for the website — a metered production deploy per content merge, and the call an
  account out of credits refuses.
- **Keep Netlify's Git builds and only add previews.** Rejected: it is the two-builder race this repo
  already refused for the app, a production deploy each merge, and a refusal that lands where no gate
  can see it. Stopping the builds is also what makes the preview comment the repo's to write, in place
  of Netlify's own.
- **A `promote` input and publish job, as the app's workflow has.** Rejected: the UI publish is free
  and instant here, and a second promotion path would leave two ways to publish with nothing to
  choose between them. The app's publish job exists because hand-promotion is unusable over there.
- **Deploy from the Tests workflow's website job.** Rejected on ADR 0003's own ground: the gate and
  the deploy stay separate, so a deploy remains a workflow whose changes are reasoned about as deploys.
- **Preview the gated artifact.** Rejected as impossible, not as a choice: an artifact uploaded in a
  Tests run cannot be downloaded in a Deploy run's pull-request execution, and every website PR runs
  both workflows.
- **Reuse the app's `NETLIFY_SITE_ID`.** Rejected: the website is a site of its own
  (ADR 0154's counterpart — storybook reused the app's ids because it lives on the app's site; the
  website does not), so a second site id is new information a secret has to carry.

## Consequences

- Netlify's Git builds are off for both sites; the repo is the only builder of either. Until the
  website site's builds are stopped, a merge has two builders racing for it — this is the one manual
  step with teeth, and it has to land with or before the workflow merge.
- A merge touching `website/**` is gated by the same suite a pull request runs: `tests.yml`'s website
  job answers both triggers now (its own `pull_request` run, and the call from the deploy workflow,
  which names the website area with `areas: website` so the run carries the website build and nothing
  else), and the deploy workflow uploads the build for anything but a pull request, the way the app's
  `app-dist` handoff does. `deploy.yml`'s call names the app area the same way, so neither deploy
  re-runs the gates of an area it doesn't ship; a CI change is still exercised by every area on the
  pull request that makes it.
- `tests.yml`'s own push trigger gives `website/**` up — it is the deploy workflow's trigger that owns
  it now, with its file beside `deploy.yml` in the exclusions — so one push is tested once, and a push
  touching both sites runs both Deploy workflows, each gating its own area: the same gates an
  `app/**`-and-`plugin/**` push runs, split across two runs rather than doubled in each.
- The waitlist form still works: Netlify's form detection runs at deploy time over the static HTML,
  so a CLI deploy is processed like a Git build's. Submissions made from a preview URL land on the
  same form as production's.
- `netlify deploy` builds the project first unless `--no-build` (its reference: "Builds your project
  locally (unless –no-build or –remote is specified)"). This workflow's deploy jobs install no build
  toolchain — the candidate's bytes are the gate's artifact and the preview's are its own build step —
  so the flag is on both deploys. The first merge's candidate deploy ran without it, re-ran
  `netlify.toml`'s `pnpm build` on a runner without pnpm, and failed `127` before uploading anything;
  the preview deploys had carried the same latent double-build unnoticed, because their job installs
  pnpm for its own build.
- `PUBLIC_COMMUNITY_URL` is the leaderboard's only configuration: a repository variable of that name
  (the app deployment's base URL — `https://app.hermesgots.dev`, measured live in this session; the
  site itself is at `hermesgots.dev`, which serves no functions). A build without it — a fork's run,
  the variable unset — ships the board's marked sample data rather than a broken page: that fallback
  is the site's own client behaviour, and `astro dev` starts there too, so an offline session builds
  quietly.
- A fork's pull request fails its preview deploy visibly, where secrets are absent from the event —
  the same shape `storybook.yml`'s pull-request deploys already have. No deployment leaks.
- Rollback keeps both paths the app has: re-run a failed run from the Actions UI, or Netlify's own
  publish of an older deploy; a published deploy that turned out wrong is repaired by publishing the
  previous one. The candidate alias holds the newest merge's deploy.
- The one metered call left for the website is none: a merge deploys an alias (free), a publish
  publishes an existing deploy (free). Netlify's credits are spent only by what the app deliberately
  still spends them on.
