/**
 * The Mac app's update feed, the two files a release needs for it (ADR 0311):
 *
 *   node scripts/mac-updates.mjs config <out.json> [--artifacts]
 *     The `tauri build --config` overlay: the updater's public key, from TAURI_UPDATER_PUBKEY, and the
 *     feed it reads. `--artifacts` also asks for the signed update bundle, which only a release
 *     builds, since signing it needs the private key. With no key set it writes `{}`: the build is
 *     the same app, and the shell skips the updater (src-tauri/src/update.rs).
 *
 *   node scripts/mac-updates.mjs feed <out.json> --version V --tag T --bundle NAME --signature FILE
 *     The `latest.json` a release carries: the version, and the bundle every Mac downloads — one
 *     universal bundle, named for both architectures a Mac reports.
 *
 * The feed is the newest GitHub release's `latest.json`, so a release that didn't move the app copies
 * the previous one forward (release.yml) rather than leaving the feed missing.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

export const REPOSITORY = "gotsfather/hermesgots"
export const FEED = `https://github.com/${REPOSITORY}/releases/latest/download/latest.json`
/** The targets the updater asks for on a Mac: the running machine's. A universal bundle is both. */
export const MAC_TARGETS = ["darwin-aarch64", "darwin-x86_64"]

export function buildConfig(pubkey, { artifacts = false } = {}) {
  const key = pubkey?.trim()
  if (!key) return {}
  return {
    ...(artifacts ? { bundle: { createUpdaterArtifacts: true } } : {}),
    plugins: { updater: { pubkey: key, endpoints: [FEED] } },
  }
}

export function buildFeed({ version, tag, bundle, signature, date = new Date() }) {
  if (!version || !tag || !bundle || !signature?.trim()) {
    throw new Error("a feed needs a version, a tag, a bundle and its signature")
  }
  const url = `https://github.com/${REPOSITORY}/releases/download/${tag}/${encodeURIComponent(bundle)}`
  const entry = { url, signature: signature.trim() }
  return {
    version,
    pub_date: date.toISOString(),
    platforms: Object.fromEntries(MAC_TARGETS.map((target) => [target, entry])),
  }
}

function option(args, name) {
  const at = args.indexOf(name)
  return at === -1 ? undefined : args[at + 1]
}

function main([command, out, ...args]) {
  if (command === "config" && out) {
    const config = buildConfig(process.env.TAURI_UPDATER_PUBKEY, {
      artifacts: args.includes("--artifacts"),
    })
    if (!config.plugins)
      console.log("TAURI_UPDATER_PUBKEY is not set: this build won't update itself")
    writeFileSync(out, `${JSON.stringify(config, null, 2)}\n`)
    return 0
  }
  if (command === "feed" && out) {
    const signatureFile = option(args, "--signature")
    const feed = buildFeed({
      version: option(args, "--version"),
      tag: option(args, "--tag"),
      bundle: option(args, "--bundle"),
      signature: signatureFile ? readFileSync(signatureFile, "utf8") : undefined,
    })
    writeFileSync(out, `${JSON.stringify(feed, null, 2)}\n`)
    return 0
  }
  console.error(
    "usage: mac-updates.mjs config <out> [--artifacts] | feed <out> --version V --tag T --bundle NAME --signature FILE",
  )
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
