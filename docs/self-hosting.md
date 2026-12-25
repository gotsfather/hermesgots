# Self-hosting Gots

Gots is the app and your Hermes host. The host keeps its bots' chats and work, and the Gots plugin on it also holds the synced documents: the first host you link from the app becomes the sync server, and the hosts that share its documents form a sync group. Self-hosting means running a copy of the app yourself instead of opening [app.hermesgots.dev](https://app.hermesgots.dev) — your chats and your bots' work already live on your own host either way.

What you get out of it is your own copy of the app and your synced documents on your own host, plaintext in the plugin's store, with no vault or account in front of them; signing in from Settings › Sign in is optional and only enables Android Firebase push and the Community leaderboard (ADR 0295). Sign-in is host-wide: once one device signs in, every device linked to that host inherits the signed-in connection, and the host is disconnected only when the last signed-in device signs out. What you take on is running it: a Netlify site for the app and, if you want an APK of your own, the Android build. The Netlify functions (`registry`, `sync` and `community`) stay for the deprecated `app/`, the one-time migration of its old documents and the new app's optional account features.

This guide is the whole path, in the order you need it.

## What you need

- A Netlify account and this repository.
- A machine with Node 22 and pnpm 10 to build locally (Netlify does its own builds; this is for an Android APK or a local check).
- A Hermes host, 0.22.5 or newer, with the Gots plugin. That part is yours whether or not you self-host.
- Optional, for an APK: JDK 21 and the Android SDK, plus a Firebase project if you want push notifications on Android.

## 1. Deploy the app and its legacy functions

The sync server is your Hermes host, not Netlify. The site and the legacy functions are one Netlify deploy: `netlify.toml` at the repository root builds `app-next/` (`pnpm build`, publish `app-next/dist`), serves the three functions in `app/netlify/functions` — `registry`, `sync` and `community` — and rewrites everything else to `index.html`. The deprecated old app (`app/`) is no longer deployed; its functions and the share page still ship from there.

1. In Netlify, **Add new site → Import an existing project**, pick your fork. The build settings come from `netlify.toml`; leave them alone.
2. Let the site deploy once. Note its address — everything below uses it.

> **Two ways to deploy.** This is how a fork works with nothing set up. The upstream project instead builds in GitHub Actions and publishes by hand (`.github/workflows/deploy.yml`), with Netlify's own Git builds switched off for its site; that path needs `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` as repository secrets. Sharing a mission needs the `SHARE_URL` variable, the share page's own address: the `share` gate builds that page, and it doesn't build without it. Staging the share page beside a merge's candidate adds three more: the `NETLIFY_SHARE_SITE_ID` secret names the share page's own site, and the `MEMENTO_CANDIDATE_URL` and `SHARE_CANDIDATE_URL` variables name the app's candidate and that staging page — with either variable unset, a merge stages no share page. Either is fine — pick one and keep it. [The secrets and variables CI reads](#5-the-secrets-and-variables-ci-reads) lists every name the workflows take, and what an unset one costs.

### Identity (optional account features)

The new app opens on local bots and links a host by its QR code or address and key without Netlify Identity. Signing in from **Settings › Sign in** after setup is optional and enables two things only: native Android Firebase push and the Community leaderboard (ADR 0295). One sign-in connects the host for every device linked to it; Netlify counts signed-in devices and disconnects the host only when the last one signs out. The deprecated `app/`, the one-time import of its old documents and mission share uploads also use Identity. A deploy that uses any of them turns it on:

- **Project configuration → Identity**: enable it.
- **Registration → External providers**: add GitHub (and Google too if you want Google sign-in available).
- **Registration preferences**: **Invite only**, then invite yourself, and anyone else you want on your deployment. Open registration would let any Identity account sign in and mint host credentials, so keep it invite-only.

### Storage

Your synced documents — `bots`, `prompts`, `settings`, `shares`, `code` and `appearance` — live plaintext in the Gots plugin store on the sync server host, in `$HERMES_HOME/plugin-data/gots/gots.db` (`sync_docs`), with no Netlify setup for them. The first host a device links is the sync server; there is no encryption key, vault or inbox in front of them, so anyone with the host key or disk access can read them.

Netlify Blobs still holds what the legacy functions keep: the legacy registry's link codes and sealed bot records, the account's minted host-credential records, the old sealed documents (the deprecated app's `bots`, `prompts`, `settings`, `shares` and `code` plus its `vault` and `inbox`), counts, and the community board. Those old documents are sealed on the device before they arrive, with a data key that only the old passkey or recovery code unwraps. The new app reads them once on the first link, unseals them and merges them into the host's plaintext copies; the old Netlify copies stay in place.

### Environment variables

Set these under **Project configuration → Environment variables**. Only the first matters for the app itself; the rest are for the legacy functions and Android push.

| Variable | Needed for | What it is |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Android push | A Firebase service account's JSON, with permission to send through Cloud Messaging. It stays in the function: a phone never holds it, and neither does a Hermes host. |
| `GITHUB_TOKEN` | Community avatars | Optional. Without it the leaderboard still lists people; it just can't resolve a login to an avatar. |

`URL` is Netlify's own and is already there.

### A domain

If you point a custom domain at the site, use it everywhere from here on: add it to the host's `API_SERVER_CORS_ORIGINS` (or pass `--origin` to `hermes gots link`) and in the Android build below. A mismatch shows up as a failed fetch the app cannot explain.

## 2. Link your host

On the Hermes host's default profile:

```bash
hermes plugins install gotsfather/hermesgots/plugin --enable
hermes gateway restart
```

Then run the no-code link from that host's default profile (a named `/p/<profile>` profile is refused and sync never serves or links one):

```bash
hermes gots link --url https://your-host.example \
  --origin https://your-site.example
```

It asks for the address your phone reaches this host at when `--url` is not given, and saves it. It writes whichever of these the profile's `.env` is missing — adding the app's own origins (`https://app.hermesgots.dev`, `https://localhost` and the Mac app's `tauri://localhost`) plus each repeatable `--origin` value — and turns Gots on as a delivery platform:

```bash
API_SERVER_ENABLED=true
API_SERVER_KEY=<64 characters>
API_SERVER_CORS_ORIGINS=https://app.hermesgots.dev,https://localhost,tauri://localhost,https://your-site.example
```

If you would rather write them by hand, `API_SERVER_KEY` is any 64-character string — `openssl rand -hex 32` makes one — and the app sends it as its bearer token. Keep the origin list exact: scheme and host, no trailing slash. `--yes` accepts the defaults.

It prints a `gots://link?url=…&key=…` deep link and a terminal QR code (or `Address:` and `Key:` lines when the `qrcode` module is absent), and asks for a gateway restart. Scan the QR code with the phone camera, or open Gots's setup and enter the same address and key in the inline **Host address** and **API key** fields. The first host a device links becomes its sync server; link another host the same way (or from Settings's Hosts page) and it joins the same sync group as a bot host. The QR code carries the host's API key, so treat it like a password. A host on plain `http://` outside loopback makes the command warn: a browser on an `https://` page won't call it, so use HTTPS (Tailscale Serve, a tunnel), and keep that origin in `API_SERVER_CORS_ORIGINS`.

### Moving the old Netlify documents

On the first link, a device that still holds the deprecated app's Netlify Identity session (the `nf_jwt` cookie on the web, the old Android `gots-identity` local tokens) and its old data key in the `gots` IndexedDB database `vault` row pulls the old sealed `bots`, `prompts`, `settings`, `shares` and `code` documents, unseals them and merges them into the host's copies. It skips `vault` and `inbox`. A device without either credential links normally and imports nothing; a failed host write leaves the import pending for the next sync. The old `<code> --site <url>` link and `/p/<profile>` serving remain for the deprecated app and its registry. [The plugin's README](../plugin/README.md) covers what those routes do.

## 3. Build the Android app yourself

The APK is a Capacitor wrapper around the same web build, so a self-hosted APK is a build of your own site.

### Debug build, for one phone

```bash
cd app-next
pnpm install
VITE_SITE_URL=https://your-site.example pnpm build:android   # vite build --mode native, then cap sync android
pnpm exec cap open android
```

From Android Studio, Run. Or from the command line, which leaves an APK you can sideload:

```bash
cd app-next/android
./gradlew assembleDebug
```

The debug APK lands at `app-next/android/app/build/outputs/apk/debug/app-debug.apk`. `allowMixedContent` is on, so a host on a LAN or Tailscale over plain HTTP works from it.

`VITE_SITE_URL` is the APK's own address, and it is baked in at build time: the web app uses whatever origin served it, while the native build has no origin to ask, so this is how it finds your deployment's legacy Netlify site for the one-time migration and the deprecated app's registry. Leave it out and migration has nowhere to go.

### A release build

Three things separate a release APK from a debug one: the build points at production, it is signed with a keystore you keep, and it carries a version code no earlier build can outrank — both workflows stamp it from the build's own minute (`docs/adr/0182-a-builds-version-code-is-when-it-was-built.md`), which a number derived from the app's version could not promise.

```bash
# Once: a keystore. Keep it; every future build has to use it to update in place.
keytool -genkeypair -v -keystore gots-release.jks -alias gots \
  -keyalg RSA -keysize 4096 -validity 10000

cd app-next
# The native build's web assets, pointed at production. Nothing here is a version: Gradle is what
# stamps the APK, so the code and the name go on the command that runs it, below.
VITE_SITE_URL=https://your-site.example pnpm build:android

cd android
# Gradle reads both of these off its own environment. A hand build has no CI to stamp its minute, so
# it asks the same leaf CI asks, and `--print` prints the code with no workflow's `$GITHUB_ENV` to
# fill. Without a code at all, Gradle's default of 1 installs over nothing already on the phone, so
# outside a workflow the script refuses to run without `--print`.
ANDROID_VERSION_CODE="$(node ../../.github/scripts/build-code.mjs --print)" \
ANDROID_VERSION_NAME=0.1.0 \
ANDROID_KEYSTORE_PATH="$PWD/../../gots-release.jks" \
ANDROID_KEYSTORE_PASSWORD=… ANDROID_KEY_ALIAS=gots ANDROID_KEY_PASSWORD=… \
  ./gradlew assembleRelease
```

`app-next/android/app/build.gradle` signs a release build only when `ANDROID_KEYSTORE_PATH` is set; without it the APK comes out unsigned, and it takes the code and the name from `ANDROID_VERSION_CODE` and `ANDROID_VERSION_NAME`. The code is when the build was made, not what it is a version of, and nothing derives one from the app's version: every build — a workflow's or yours — stamps the minute it was built, through the one leaf above (`docs/adr/0182-a-builds-version-code-is-when-it-was-built.md`), and a hand build names its own `ANDROID_VERSION_NAME`.

`VITE_SITE_URL` is read only by the native builds, Android and Mac — the web app uses whatever origin served it — and it names your deployment's legacy Netlify site for migration and the deprecated app's registry, and the site a server's sign-in returns to.

### Building it in CI instead

`.github/workflows/android-release.yml` builds a signed APK of the app (`app-next/`) for a dated tag (`v2026.09.17`), and `.github/workflows/android.yml` builds one per push to main for the Firebase tester group, and puts it on the rolling `latest` GitHub pre-release when it is signed with your keystore. Neither needs Firebase: a fork that sets no `FIREBASE_*` name still builds both APKs, publishes the release page and keeps the artifact, and the distribution to testers quietly reaches nobody. To use them in your fork, set the keystore and Firebase secrets they read — every name the workflows take, with what an unset one costs, is one list in [The secrets and variables CI reads](#5-the-secrets-and-variables-ci-reads).

## 4. Push notifications

There are three ways a device can be notified, and the app uses the ones its build and account offer.

- **ntfy**, from your host: set `NTFY_SERVER_URL` and, where your server asks for auth, `NTFY_TOKEN` in the profile's `.env`, then join the phone in **Settings → Notifications → ntfy**. Nothing leaves your infrastructure except what ntfy itself carries. A signed-out Android build offers ntfy alone.
- **Firebase**, from your Netlify site: in `app-next`, sign in from **Settings › Sign in** on an approved account first — a signed-out Android build hides Firebase and offers ntfy alone — and set `FIREBASE_SERVICE_ACCOUNT` on the site; the APK needs `google-services.json` in its build (`FIREBASE_GOOGLE_SERVICES` in CI). The plugin then asks the registry to send with the account-minted host credential, so the service account key stays on the function and never on a host or a phone (ADR 0295).

A PWA on a desktop or an Android phone can also subscribe to browser push, which needs no Firebase at all and works signed out.

## 5. The secrets and variables CI reads

Nothing in the code names a deployment: an address is a repository variable or it is absent, and the
workflows read these names and nothing else, so a fork that runs them has to set them under
**Settings → Secrets and variables → Actions**. Sharing is the one piece with no default at all: the
app links a shared mission to a share site, the share page's build refuses to run without one, and a
build given no address of its own says so rather than guessing.

Two of these are **baked into the app's build** (`VITE_SHARE_URL` and `VITE_SHARE_CANDIDATE_URL`, read
from `SHARE_URL` and `SHARE_CANDIDATE_URL`): editing the variable changes the next build, never a
deploy already serving. That is the one thing about this list worth remembering, because the failure
looks like a code bug — a candidate deploy with no `SHARE_CANDIDATE_URL` refuses to share with
*"This build of Gots has no share site to make a link on."*

| Name | Kind | Read by | What it is, and what an unset one costs |
| --- | --- | --- | --- |
| `NETLIFY_AUTH_TOKEN` | secret | every deploy job | the Netlify CLI's token. Unset, no run deploys anything. |
| `NETLIFY_SITE_ID` | secret | `deploy.yml` | the app site's own id: a merge's `candidate`, a hand-run candidate and a promotion all deploy there. Unset, the app isn't deployed. |
| `NETLIFY_SHARE_SITE_ID` | secret | `deploy.yml` | the share page's own site. Unset, no run can publish or stage that page, so a new link opens nowhere. |
| `NETLIFY_WEBSITE_SITE_ID` | secret | `deploy-website.yml` | the website's own site. Unset, the website isn't deployed; the app is unaffected. |
| `MEMENTO_SITE_URL` | variable | `tests.yml`, `deploy.yml`, `android.yml`, `android-release.yml`, `macos.yml`, `macos-release.yml` | production's app address. The share page proxies `/api/share` to it, and a release APK and Mac app point at it. Unset, the app and share gates fail: the share page's build needs it. A Mac build without it has no site to name, so signing in to a server is refused there. |
| `MEMENTO_CANDIDATE_URL` | variable | `deploy.yml`, `android.yml`, `macos.yml` | the app's `candidate` alias, `https://candidate--<app site>.netlify.app`, which `deploy.yml` deploys. The staging share page proxies to it and the tester APK and Mac app sign in through it. Unset, a merge stages no share page — the run stays green and says what it skipped — and the tester APK and Mac app use production. |
| `SHARE_URL` | variable | `tests.yml`, `deploy.yml`, `android.yml` | production's share address, baked into the app as `VITE_SHARE_URL`. Unset, the app gates fail and production has no page to link to. |
| `SHARE_CANDIDATE_URL` | variable | `tests.yml`, `deploy.yml`, `android.yml` | the share page's `candidate` alias, `https://candidate--<share site>.netlify.app`, baked in as `VITE_SHARE_CANDIDATE_URL`. Unset, a candidate deploy stages no page and makes no links: sharing there says *"This build of Gots has no share site to make a link on."* |
| `PUBLIC_COMMUNITY_URL` | variable | `tests.yml`, `deploy-website.yml` | the app deployment's base URL, which the website's leaderboard reads. Unset, the leaderboard ships its marked sample data. |
| `SENTRY_DSN` | variable | the app gates, both Android workflows | crash reports' DSN, as `VITE_SENTRY_DSN`. Unset, nothing is reported. |
| `SENTRY_AUTH_TOKEN` | secret | the app gates | uploads source maps for a stack trace, then drops them from `dist`. Unset, the build is what it was before Sentry. |
| `FIREBASE_GOOGLE_SERVICES` | secret | both Android workflows | `google-services.json`, as JSON or base64. Unset, the APK builds without Android push. |
| `FIREBASE_SERVICE_ACCOUNT` | secret | both Android workflows | the same service account as on Netlify (§1), for App Distribution. Unset, nothing is distributed. |
| `FIREBASE_APP_ID` | variable | both Android workflows | the Firebase app both channels distribute to. |
| `FIREBASE_TESTER_GROUPS` | variable | `android.yml` | the group a merge's build reaches; defaults to `testers`. |
| `FIREBASE_RELEASE_TESTER_GROUPS` | variable | `android-release.yml` | the group a release tag's APK reaches. Unset, a release reaches no testers — the step still runs and says so. |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | secrets | both Android workflows | the keystore a release is signed with. Unset, the APK comes out unsigned. |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | secrets | `macos-release.yml`, `macos.yml` on main | the updater's private key (`tauri signer generate`), which signs a Mac update bundle. Unset, no Mac release is built and no merge reaches the Latest channel. |
| `MAC_SIGNING_CERTIFICATE`, `MAC_SIGNING_CERTIFICATE_PASSWORD` | secrets | `macos.yml`, `macos-release.yml` | the self-signed certificate (`app-next/scripts/mac-signing.sh make`) every Mac build is signed with, so a Mac keeps its Accessibility and Input Monitoring grants across updates. Unset, a build signs with a throwaway certificate and no Mac release is built. |
| `TAURI_UPDATER_PUBKEY` | variable | `macos.yml`, `macos-release.yml` | its public half, built into the Mac app. Unset, a Mac build doesn't update itself. |

`GITHUB_TOKEN` in a workflow is the run's own token, not a secret to add; the one the community
function wants is a Netlify environment variable (§1). `BENCHLM_DATA_KEY` (`benchlm-match.yml`)
belongs to the benchmark, not to a deployment.

A fork that only lets Netlify build from Git — the default path in §1 — needs none of this, and gets
no sharing: there is no share page to link to.

## Checklist

- [ ] Site deployed, and its address noted.
- [ ] If you want Android Firebase push, the Community leaderboard, the deprecated app, the one-time migration or share uploads: Identity on, GitHub added as a provider, registration invite-only, and you are invited and can sign in (in the new app from Settings › Sign in).
- [ ] `FIREBASE_SERVICE_ACCOUNT` set, if you want Android push.
- [ ] `hermes gots link --url https://your-host.example --origin https://your-site.example` ran on the default profile; `API_SERVER_ENABLED=true`, `API_SERVER_KEY` and `API_SERVER_CORS_ORIGINS` are in its `.env`, with the gateway restarted after.
- [ ] QR code scanned (or address and key entered in Gots) and the host shows in the app.
- [ ] Android and Mac builds have `VITE_SITE_URL` pointing at the same address.
- [ ] If you build in CI: the secrets and variables it reads are set — [the list](#5-the-secrets-and-variables-ci-reads) says which, and what an unset one costs.

## When it doesn't work

| What you see | What it usually is |
| --- | --- |
| The app opens to a sign-in screen you can't get past | The deprecated app has Identity on but you aren't invited, or the GitHub provider isn't added. The new app opens on setup's welcome and offers sign-in later under Settings › Sign in. |
| `Failed to fetch` on every request, on a phone only | The host is on `http://` behind an `https://` page; use HTTPS (Tailscale Serve, a tunnel), and add that origin to `API_SERVER_CORS_ORIGINS`. |
| A bot links, then shows as offline | The gateway wasn't restarted after the `.env` lines were written or `hermes gots link` ran, so the API server isn't listening. |
| The app says a host is in another sync group | That host already belongs to a different sync group than this device's sync server; use the host that minted the group as the sync server, or link a host with no group. |
| Function answers 401 | The session expired, or the Android build's `VITE_SITE_URL` names a different site than the one you're signed in to. |
| Nothing arrives on Android, web push works | `google-services.json` wasn't in the APK's build, or `FIREBASE_SERVICE_ACCOUNT` is unset, or the FCM registration hasn't happened yet (it happens at app start). |
| An APK won't install over the last one | The build already on the phone is newer — its minute is later — or this APK was built outside a workflow with no code at all, so it carries Gradle's default of 1 and installs over nothing already there. |
| Sharing says *"This build of Gots has no share site to make a link on."* | That build was made without a share address: a candidate deploy links to its own staging page (`SHARE_CANDIDATE_URL`), never production's, and production's is `SHARE_URL`. The address is baked into the build, so set the variable and let the next deploy to `main` rebuild — editing it alone changes nothing already served. |
