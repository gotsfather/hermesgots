# Self-hosting Gots

Gots is three pieces: the app, an optional sync server, and your Hermes host. Self-hosting means running the first two yourself instead of opening [app.hermesgots.dev](https://app.hermesgots.dev) — your chats and your bots' work already live on your own host either way.

What you get out of it is your own copy of the app and your own encrypted vault, so nothing about your accounts passes through anyone else's deployment. What you take on is running it: the Netlify site, its Identity provider, and — if you want an APK of your own — the Android build.

This guide is the whole path, in the order you need it.

## What you need

- A Netlify account and this repository.
- A machine with Node 22 and pnpm 10 to build locally (Netlify does its own builds; this is for an Android APK or a local check).
- A Hermes host, 0.22.5 or newer, with the Gots plugin. That part is yours whether or not you self-host.
- Optional, for an APK: JDK 21 and the Android SDK, plus a Firebase project if you want push notifications on Android.

## 1. Deploy the app and the sync server

The site and the sync server are the same Netlify deploy: `netlify.toml` at the repository root builds `app/` (`pnpm build`, publish `dist`), serves the three functions in `app/netlify/functions` — `registry`, `sync` and `community` — and rewrites everything else to `index.html`.

1. In Netlify, **Add new site → Import an existing project**, pick your fork. The build settings come from `netlify.toml`; leave them alone.
2. Let the site deploy once. Note its address — everything below uses it.

> **Two ways to deploy.** This is how a fork works with nothing set up. The upstream project instead builds in GitHub Actions and publishes by hand (`.github/workflows/deploy.yml`), with Netlify's own Git builds switched off for its site; that path needs `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID` as repository secrets. Sharing a mission needs the `SHARE_URL` variable, the share page's own address: the app gates build that page, and it doesn't build without it. Staging the share page beside a merge's candidate adds three more: the `NETLIFY_SHARE_SITE_ID` secret names the share page's own site, and the `MEMENTO_CANDIDATE_URL` and `SHARE_CANDIDATE_URL` variables name the app's candidate and that staging page — with either variable unset, a merge stages no share page. Either is fine — pick one and keep it. [The secrets and variables CI reads](#5-the-secrets-and-variables-ci-reads) lists every name the workflows take, and what an unset one costs.

### Turn on Identity

The sync server and the Android app both authenticate through Netlify Identity, and a deploy with Identity on puts the app behind sign-in.

- **Project configuration → Identity**: enable it.
- **Registration → External providers**: add GitHub.
- **Registration preferences**: **Invite only**, then invite yourself, and anyone else you want on your deployment.

### Storage

Nothing to set up. The registry and sync functions keep their records in [Netlify Blobs](https://docs.netlify.com/blobs/overview/) through `getStore`, and Blobs needs no configuration beyond the site existing.

What lands there is sealed on the device before it arrives: the bot list, connection details and settings are encrypted with a data key that only your passkey or recovery code unwraps. The functions store ciphertext and counts, and cannot read either.

### Environment variables

Set these under **Project configuration → Environment variables**. Only the first matters for the app itself; the rest are for Android push and the community leaderboard.

| Variable | Needed for | What it is |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Android push | A Firebase service account's JSON, with permission to send through Cloud Messaging. It stays in the function: a phone never holds it, and neither does a Hermes host. |
| `GITHUB_TOKEN` | Community avatars | Optional. Without it the leaderboard still lists people; it just can't resolve a login to an avatar. |

`URL` is Netlify's own and is already there.

### A domain

If you point a custom domain at the site, use it everywhere from here on: in `API_SERVER_CORS_ORIGINS`, in the `--site` you link with, and in the Android build below. A mismatch shows up as a failed fetch the app cannot explain.

## 2. Point your host at your deployment

On the Hermes host:

```bash
hermes plugins install gotsfather/hermesgots/plugin --enable
hermes gateway restart
```

Then, in your copy of the app, open **Chat**, choose **Link a host** from the list's `…` menu and run the command it shows, with your own address:

```bash
hermes gots link <code> --site https://your-site.example
```

Linking is also where the API server gets sorted out. The command prints whichever of these your profile's `.env` is missing, offers to write them, and asks you for a gateway restart:

```bash
API_SERVER_ENABLED=true
API_SERVER_KEY=<64 characters>
API_SERVER_CORS_ORIGINS=https://your-site.example
```

If you would rather write them by hand, `API_SERVER_KEY` is any 64-character string — `openssl rand -hex 32` makes one — and the app sends it as its bearer token. Keep the origin list exact: scheme and host, no trailing slash.

To link another profile as a second bot, install the plugin there too and point the app at `/p/<profile>/v1` with that profile's key. [The plugin's README](../plugin/README.md) covers what those routes do.

## 3. Build the Android app yourself

The APK is a Capacitor wrapper around the same web build, so a self-hosted APK is a build of your own site.

### Debug build, for one phone

```bash
cd app
pnpm install
VITE_SITE_URL=https://your-site.example pnpm build:android   # vite build --mode native, then cap sync android
pnpm exec cap open android
```

From Android Studio, Run. Or from the command line, which leaves an APK you can sideload:

```bash
cd app/android
./gradlew assembleDebug
```

The debug APK lands at `app/android/app/build/outputs/apk/debug/app-debug.apk`. `allowMixedContent` is on, so a host on a LAN or Tailscale over plain HTTP works from it.

`VITE_SITE_URL` is the APK's own address, and it is baked in at build time: the web app uses whatever origin served it, while the native build has no origin to ask, so this is how it finds your deployment's registry when it links a host. Leave it out and linking has nowhere to go.

### A release build

Three things separate a release APK from a debug one: the build points at production, it is signed with a keystore you keep, and it carries a version code no earlier build can outrank — both workflows stamp it from the build's own minute (`docs/adr/0182-a-builds-version-code-is-when-it-was-built.md`), which a number derived from the app's version could not promise.

```bash
# Once: a keystore. Keep it; every future build has to use it to update in place.
keytool -genkeypair -v -keystore gots-release.jks -alias gots \
  -keyalg RSA -keysize 4096 -validity 10000

cd app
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

`app/android/app/build.gradle` signs a release build only when `ANDROID_KEYSTORE_PATH` is set; without it the APK comes out unsigned, and it takes the code and the name from `ANDROID_VERSION_CODE` and `ANDROID_VERSION_NAME`. The code is when the build was made, not what it is a version of, and nothing derives one from the app's version: every build — a workflow's or yours — stamps the minute it was built, through the one leaf above (`docs/adr/0182-a-builds-version-code-is-when-it-was-built.md`), and a hand build names its own `ANDROID_VERSION_NAME`.

`VITE_SITE_URL` is read only by the native build — the web app uses whatever origin served it — and it is what the APK uses to name your deployment when it links a host.

### Building it in CI instead

`.github/workflows/android-release.yml` builds a signed APK for a dated tag (`v2026.09.17`), and `.github/workflows/android.yml` builds one of the new app (`app-next/`) per push to main for the Firebase tester group. Neither needs Firebase: a fork that sets no `FIREBASE_*` name still builds both APKs, publishes the release page and keeps the artifact, and the distribution to testers quietly reaches nobody. To use them in your fork, set the keystore and Firebase secrets they read — every name the workflows take, with what an unset one costs, is one list in [The secrets and variables CI reads](#5-the-secrets-and-variables-ci-reads).

## 4. Push notifications

There are two transports, and the app can use either.

- **ntfy**, from your host: set `NTFY_SERVER_URL` and `NTFY_TOKEN` in the profile's `.env`, then join the phone in **Settings → Notifications → ntfy**. Nothing leaves your infrastructure except what ntfy itself carries.
- **Firebase**, from your Netlify site: the Android build needs `google-services.json` at `app/android/app/google-services.json`, and the site needs `FIREBASE_SERVICE_ACCOUNT`. The plugin then asks the registry to send, so the service account key stays on the function and never on a host or a phone.

A PWA on a desktop or an Android phone can also subscribe to browser push, which needs no Firebase at all.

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
| `NETLIFY_SITE_ID` | secret | `deploy.yml`, `deploy-next.yml` | the app site's own id: a merge's `candidate`, the new app's `candidate-next` and a promotion all deploy there. Unset, the app isn't deployed. |
| `NETLIFY_SHARE_SITE_ID` | secret | `deploy.yml` | the share page's own site. Unset, no run can publish or stage that page, so a new link opens nowhere. |
| `NETLIFY_WEBSITE_SITE_ID` | secret | `deploy-website.yml` | the website's own site. Unset, the website isn't deployed; the app is unaffected. |
| `MEMENTO_SITE_URL` | variable | `tests.yml`, `deploy.yml`, `android-release.yml` | production's app address. The share page proxies `/api/share` to it and a release APK points at it. Unset, the app gates fail: the share page's build needs it. |
| `MEMENTO_CANDIDATE_URL` | variable | `deploy.yml`, `android.yml` | the app's `candidate` alias, `https://candidate--<app site>.netlify.app`. The staging share page proxies to it and a merge's test APK signs in through it. Unset, a merge stages no share page — the run stays green and says what it skipped. |
| `MEMENTO_CANDIDATE_NEXT_URL` | variable | `android.yml` | the new app's `candidate-next` alias, `https://candidate-next--<app site>.netlify.app`, which `deploy-next.yml` deploys. A merge's test APK, now the new app's, signs in through it. Unset, that APK uses `MEMENTO_CANDIDATE_URL` instead. |
| `SHARE_URL` | variable | `tests.yml`, `deploy.yml` | production's share address, baked into the app as `VITE_SHARE_URL`. Unset, the app gates fail and production has no page to link to. |
| `SHARE_CANDIDATE_URL` | variable | `tests.yml`, `deploy.yml` | the share page's `candidate` alias, `https://candidate--<share site>.netlify.app`, baked in as `VITE_SHARE_CANDIDATE_URL`. Unset, a candidate deploy stages no page and makes no links: sharing there says *"This build of Gots has no share site to make a link on."* |
| `PUBLIC_COMMUNITY_URL` | variable | `tests.yml`, `deploy-website.yml` | the app deployment's base URL, which the website's leaderboard reads. Unset, the leaderboard ships its marked sample data. |
| `SENTRY_DSN` | variable | the app gates, both Android workflows | crash reports' DSN, as `VITE_SENTRY_DSN`. Unset, nothing is reported. |
| `SENTRY_AUTH_TOKEN` | secret | the app gates | uploads source maps for a stack trace, then drops them from `dist`. Unset, the build is what it was before Sentry. |
| `FIREBASE_GOOGLE_SERVICES` | secret | both Android workflows | `google-services.json`, as JSON or base64. Unset, the APK builds without Android push. |
| `FIREBASE_SERVICE_ACCOUNT` | secret | both Android workflows | the same service account as on Netlify (§1), for App Distribution. Unset, nothing is distributed. |
| `FIREBASE_APP_ID` | variable | both Android workflows | the Firebase app both channels distribute to. |
| `FIREBASE_TESTER_GROUPS` | variable | `android.yml` | the group a merge's build reaches; defaults to `testers`. |
| `FIREBASE_RELEASE_TESTER_GROUPS` | variable | `android-release.yml` | the group a release tag's APK reaches. Unset, a release reaches no testers — the step still runs and says so. |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | secrets | both Android workflows | the keystore a release is signed with. Unset, the APK comes out unsigned. |

`GITHUB_TOKEN` in a workflow is the run's own token, not a secret to add; the one the community
function wants is a Netlify environment variable (§1). `BENCHLM_DATA_KEY` (`benchlm-match.yml`)
belongs to the benchmark, not to a deployment.

A fork that only lets Netlify build from Git — the default path in §1 — needs none of this, and gets
no sharing: there is no share page to link to.

## Checklist

- [ ] Site deployed, and its address noted.
- [ ] Identity on, GitHub added as a provider, registration invite-only.
- [ ] You are invited and can sign in.
- [ ] `FIREBASE_SERVICE_ACCOUNT` set, if you want Android push.
- [ ] `API_SERVER_ENABLED`, `API_SERVER_KEY` and `API_SERVER_CORS_ORIGINS` in the profile's `.env`, with the gateway restarted after.
- [ ] `hermes gots link … --site https://your-site` succeeded and the bot shows in the app.
- [ ] Android build has `VITE_SITE_URL` pointing at the same address.
- [ ] If you build in CI: the secrets and variables it reads are set — [the list](#5-the-secrets-and-variables-ci-reads) says which, and what an unset one costs.

## When it doesn't work

| What you see | What it usually is |
| --- | --- |
| The app opens to a sign-in screen you can't get past | Identity is on but you aren't invited, or the GitHub provider isn't added. |
| `Failed to fetch` on every request, on a phone only | The host is on `http://` behind an `https://` page; use HTTPS (Tailscale Serve, a tunnel), and add that origin to `API_SERVER_CORS_ORIGINS`. |
| A bot links, then shows as offline | The gateway wasn't restarted after the `.env` lines were written, so the API server isn't listening. |
| Function answers 401 | The session expired, or the Android build's `VITE_SITE_URL` names a different site than the one you're signed in to. |
| Nothing arrives on Android, web push works | `google-services.json` wasn't in the APK's build, or `FIREBASE_SERVICE_ACCOUNT` is unset, or the FCM registration hasn't happened yet (it happens at app start). |
| An APK won't install over the last one | The build already on the phone is newer — its minute is later — or this APK was built outside a workflow with no code at all, so it carries Gradle's default of 1 and installs over nothing already there. |
| Sharing says *"This build of Gots has no share site to make a link on."* | That build was made without a share address: a candidate deploy links to its own staging page (`SHARE_CANDIDATE_URL`), never production's, and production's is `SHARE_URL`. The address is baked into the build, so set the variable and let the next deploy to `main` rebuild — editing it alone changes nothing already served. |
