# The Mac app

A Tauri 2 window around `app-next`'s web build. The decision and what it does not carry are
[ADR 0308](../adr/0308-a-mac-app-is-a-tauri-shell-around-the-web-build.md); this file is how it is
built, and what to check when the window opens and reaches nothing.

## Building it

```bash
cd app-next
rustup target add aarch64-apple-darwin x86_64-apple-darwin   # a universal bundle needs both
pnpm desktop:litert   # LiteRT's dylibs into src-tauri/lib/
pnpm desktop:speech   # Apple Speech's Swift helper into src-tauri/binaries/ (desktop:dev and desktop:build run both first)
pnpm desktop:dev      # vite on :5173 in a window, reloading as the page does
pnpm desktop:build    # Gots.app and Gots.dmg for this Mac's architecture
pnpm exec tauri build --target universal-apple-darwin        # both, which is what CI ships (after the two above)
```

It wants Xcode's command-line tools and a Rust toolchain (Tauri's own prerequisites page has the
rest). The bundle lands in `app-next/src-tauri/target/release/bundle/` — or
`app-next/src-tauri/target/universal-apple-darwin/release/bundle/` for the universal build — under `macos/`
and `dmg/`.

No Linux gate builds it, since Tauri does not cross-compile for macOS:
`.github/workflows/macos.yml` builds the universal bundle on `macos-latest`, or on the owner's own Mac when GitHub has no runner to give
(`docs/agents/ci.md`). It runs on a push to `main` that touches the
app, on a pull request only where it changes the Mac app's own code (`docs/agents/ci.md` lists the paths), and by
hand on any branch, and keeps the dmg as `gots-macos-dmg`, which is what anyone downloads.

## The one tie to the page

`app-next/src/lib/desktop.ts`. A Tauri webview draws no window of its own, so a `window.open` and an
`<a target="_blank">` both go nowhere:

- `openLink` (`app-next/src/lib/open-link.ts`) asks `isDesktop()` and hands the address to the shell's opener
  plugin, which opens it in the browser.
- The opener plugin already opens a plain click on a drawn `target="_blank"` http, https, mailto or
  tel link (its default `open_js_links_on_click`, a bubble listener on `window`). `handleDesktop()`,
  called once at boot from `app-next/src/main.tsx`, adds a capture-phase listener that takes the same
  press first and stops it, for two cases the plugin's does not cover: a link with a handler of its
  own (a code row's, which opens the same address through `openLink`) would otherwise open twice, and
  a Cmd-click, which the plugin skips, would otherwise go nowhere.
- A press with no target — a `Link`, a route the page pushes — stays the page's. Do not send one
  through the shell.

`gots://` links come the other way. `tauri.conf.json` registers the scheme, and `onDesktopLink` hands
each address to `onAppLink` (`app-next/src/lib/native.ts`), the one listener the Android app uses too. A
server's sign-in comes back through one (ADR 0324). macOS reads the scheme from the installed bundle,
so `desktop:dev` never receives one.

`isNative()` stays false in the shell, so every Capacitor path keeps its browser fallback; a change
that needs a *Mac* native call is a new line in `desktop.ts` and a command in `app-next/src-tauri/src/lib.rs`.

## Hold to dictate

[ADR 0310](../adr/0310-the-mac-app-dictates-with-a-held-key-and-the-phones-models.md) is the decision;
`app-next/docs/specs/dictation.md` is what it draws. The parts:

- **Dictation on the Mac and on Android is one feature, kept in sync** (ADR 0341). A change to either
  side's models, Smart engines, prompts, rules, settings or defaults lands on both in the same pull
  request, or the pull request says why one side can't have it. What differs is only what the platform
  forces: the held key and overlay for the Bubble, Apple Speech, Metal. The crate's tests read
  `LocalSttModels.kt`, `SmartTurn.kt`, the prompt files and `pass_cases.txt`, so a change to those on
  one side alone fails.
- `app-next/src-tauri/dictation/` is the engine, a crate of its own: the model catalogue and download
  store, the LiteRT calls (loaded at run time from `libLiteRt.dylib`), the TDT decoder and tokenizer,
  Smart cleanup through llama.cpp (feature `smart`, with `metal`, on Apple Silicon only), SmartPass,
  and the hold state machine. Its tests run anywhere:
  `cargo test --manifest-path app-next/src-tauri/dictation/Cargo.toml --no-default-features`.
  `tests/litert_pipeline.rs` runs the real runtime over stand-in graphs that
  `scripts/make-stand-in-models.py` writes; it needs `GOTS_LITERT_DIR` (a folder holding the Linux
  `libLiteRt.so` from the same release) and `GOTS_STAND_IN_MODELS`, and skips without them.
- `app-next/src-tauri/src/mac.rs` is the macOS side: the event tap (active, so it can keep the shortcut from the app in front, when Accessibility is allowed; listen-only where only Input Monitoring is), the clipboard, the
  focused-element check and ⌘V, the permission prompts and the overlay window's level.
  `app-next/src-tauri/src/dictation.rs` is the commands the page calls and the overlay window.
- `app-next/hold.html` and `app-next/src/hold/` are the overlay page; `app-next/src/lib/desktop-dictation.ts`
  is the page's side of the commands, and `liveLocalModelBridge` sends the model sheet and the
  composer's local takes to it on a Mac.
- **Dictation test** (ADR 0343) calls `dictation_test_clean`, `dictation_test_hear` and
  `dictation_test_done`, the phone's `testClean`, `testHear` and `testDone`. Each names its model, so
  none touches what the Mac dictates with, and a time never includes loading the model.
- `llama-cpp-2` is pinned to a git revision: the llama.cpp in its newest release refuses Coot Scribe's
  GGUF, and that failure only ever showed as takes landing as heard. No gate builds the `smart`
  feature with real weights, so after moving the pin run the four models by hand, on Linux or a Mac:
  `GOTS_SMART_MODELS=<folder of the GGUFs> cargo test --release --manifest-path app-next/src-tauri/dictation/Cargo.toml smart::tests -- --nocapture`.
- LiteRT's dylibs are not committed: `app-next/scripts/fetch-litert.mjs` fetches them by hash into
  `src-tauri/lib/`, the bundle's `macOS.frameworks` copies them into `Contents/Frameworks`, and CI
  fails a bundle without them. Bump the version with Android's Gradle pin, and both hashes with it.
- Local Transcription off sends a held take to the device's dictation bot's host as a hosted `Take`
  (ADR 0313); the switch is `localTranscription` in `hold.json`, and `holdLocal` reads it for the
  overlay and the composer alike.
- Apple Speech (ADR 0313) is `app-next/src-tauri/apple-speech/gots-speech.swift`, a helper process
  rather than Swift linked into the app. `pnpm desktop:speech` (`scripts/build-apple-speech.mjs`)
  builds it with Xcode's `swiftc` into `src-tauri/binaries/` under the three names `externalBin` asks
  for, and the bundle puts it in `Contents/MacOS/gots-speech`, where `dictation.rs` looks.
  `dictation/src/apple.rs` runs it (`status`, `install`, and one long-lived `serve` reading
  `{"wav": path}` lines); its tests drive a shell-script stand-in, so they run on Linux. Try it by
  hand with `Gots.app/Contents/MacOS/gots-speech status`. It needs Xcode 26's SDK to call
  SpeechAnalyzer; built with an older one, it answers that it can't.
- When a held key works only inside Gots's own windows: the tap was made without a grant macOS
  counts, which hears only Gots's own events (seen on a real Mac, 2026-12-24). Allow Accessibility (it takes effect at once), or
  restart Gots after allowing Input Monitoring, which macOS reads once a launch.
- When a held key does nothing: Input Monitoring is missing (the card shows Allow), the app was
  signed with another certificate and macOS forgot the grant while still showing it on (remove Gots
  from both lists with the minus button and allow it again; see **Signing**), or the
  Mac cannot load the runtime (the card says so).

## When the window reaches nothing

Four separate refusals, in this order:

1. **App Transport Security refused the request.** The bundle's `Info.plist` carries
   `NSAppTransportSecurity.NSAllowsArbitraryLoadsInWebContent` — the web view's own exemption, merged in
   because `app-next/src-tauri/tauri.conf.json` names the file under `bundle.macOS.infoPlist`. `plutil -p
   "Gots.app/Contents/Info.plist" | grep -A4 TransportSecurity` says whether the packaged app carries
   it. Do not "fix" this with `NSAllowsArbitraryLoads` (from macOS 10.12 on it is ignored once any
   narrower key is present) or `NSAllowsLocalNetworking` (unqualified, `.local` and IP addresses only,
   so a `host.tailnet.ts.net` host stays blocked) — `app-next/scripts/test-desktop-config.mjs` refuses both.
2. **WebKit refused it as mixed content.** `tauri://localhost` is a secure origin, so a plain
   `http://` host that WebKit does not count as a local address — a MagicDNS name, and a Tailscale
   `100.x` address on older WebKit — is refused before the request leaves, whatever the plist says
   (ADR 0308). Give that host HTTPS (Tailscale Serve, a tunnel), as the web build already needs.
3. **The host does not allow the page's origin.** The page inside the shell is `tauri://localhost`,
   and `plugin/link.py`'s `APP_ORIGINS` writes that into the profile's `API_SERVER_CORS_ORIGINS` when
   a host is linked. A host linked before that origin existed has to be linked again.
4. **The address is not what the Mac can reach.** A `localhost` host is the Mac; a Tailscale or LAN
   address is what a phone would have used.

## Updates

The app updates itself from the repository's GitHub releases, without the App Store
([ADR 0311](../adr/0311-the-mac-app-updates-itself-from-github-releases.md)). `src-tauri/src/update.rs`
checks its channel's feed thirty seconds after launch, every six hours and when the channel
changes, installs that build over the bundle on disk, and then asks *Restart* or *Later* in a native
dialog. Settings › This device › Updates (`components/update-channel-row.tsx`, through the shell's
`update_channel`, `set_update_channel` and `check_for_update` commands) picks the channel, and its
check button checks and installs at once: **Stable**, the newest dated
release, or **Latest**, `mac.json` on the rolling `latest` pre-release, whose Mac files every
merge's `macos.yml` run replaces.

`macos-release.yml` builds and attaches the release's Mac files when `release.yml` dispatches it (a
release that moved the app); `app-next/scripts/mac-updates.mjs` writes the build's updater config and
the feed. The updater needs its own key pair, which has nothing to do with Apple. Make it once:

```bash
cd app-next
pnpm exec tauri signer generate -w ~/.tauri/gots-updater.key
```

Then set, on the repository: the private key file's contents as the secret
`TAURI_SIGNING_PRIVATE_KEY`, its password as `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and the public key
(`~/.tauri/gots-updater.key.pub`) as the variable `TAURI_UPDATER_PUBKEY`. A lost private key means no
installed app accepts another update, so keep a copy outside GitHub. Until the variable is set, every
build skips the updater, and `macos-release.yml` refuses to run.

## Signing

Every build is signed with one self-signed certificate, `scripts/mac-signing.sh`'s. macOS keeps an
Accessibility or Input Monitoring grant for the bundle's identifier and the certificate it was signed
with, so the same certificate on every build is what lets a grant survive an update. An ad hoc
signature changes on every build: macOS then forgets the grant while System Settings still shows Gots
switched on, the Hold to dictate card keeps saying Allow, and `tccutil reset … dev.hermesgots` finds
nothing to reset. Make the certificate once, on a Mac or Linux (it needs only `openssl`; the
signing itself runs on CI's Mac):

```bash
app-next/scripts/mac-signing.sh make ~/gots-signing
```

and store what it prints as the secrets `MAC_SIGNING_CERTIFICATE` and
`MAC_SIGNING_CERTIFICATE_PASSWORD`. Keep the folder outside GitHub: a new certificate makes every Mac
allow Gots once more. `macos.yml` imports it into a keychain of its own and hands its hash to `tauri
build` as `APPLE_SIGNING_IDENTITY`, then fails a bundle whose designated requirement names no
certificate; without the secret it signs with a throwaway certificate, and `macos-release.yml` refuses
to run. A self-signed certificate doesn't satisfy Gatekeeper, so a download still opens with a
right-click Open, and the hardened runtime is off (`bundle.macOS.hardenedRuntime`), as notarization
is the only thing that needs it.

A Developer ID replaces it: Tauri reads six names from the environment.

| Name | What it is |
| --- | --- |
| `APPLE_CERTIFICATE` | a Developer ID Application certificate exported as `.p12`, base64'd |
| `APPLE_CERTIFICATE_PASSWORD` | that export's password |
| `APPLE_SIGNING_IDENTITY` | its common name, `Developer ID Application: …` |
| `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | the account and an app-specific password, for notarization |

Set them on the workflow in place of the self-signed step, turn the hardened runtime back on with the
microphone's `com.apple.security.device.audio-input` entitlement, and add `bundle.macOS.entitlements`
where a capability needs one (push does, since APNs needs the aps-environment entitlement). Moving to
it makes every Mac allow Gots once more. `docs/wiki/build-settings.md` lists every secret the CI reads, which
is where a new name is added in the same pull request.

## What it does not carry

Each is a Capacitor path with no desktop equivalent, and each falls back rather than breaking:

- **Account sign-in.** The account calls are relative to the page, which is `tauri://localhost` in
  the shell, so Netlify Identity reads as unavailable and no provider button works. A device linked
  to a host inherits that host's account instead.
- **Push notifications.** macOS pushes need APNs and a signed app; without one the app polls while
  it is open, as a browser tab does.
- **Bluetooth (the Charm screen)**, the Android back button, a tray or menu-bar item.
- **The Bubble.** Hold to dictate is the Mac's way into other apps; it needs the app open, with its
  window closed or not.
- **A file opened in a new tab** (a shelf item the Previewer can't draw): `window.open` with a
  `blob:` address draws nothing in a webview, and the shell's opener takes http, https, mailto and
  tel only.
