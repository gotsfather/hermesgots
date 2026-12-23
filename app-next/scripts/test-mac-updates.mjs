/**
 * The Mac app's update feed (scripts/mac-updates.mjs, ADR 0311). What can break here breaks quietly,
 * on every Mac at once: a feed the updater can't parse, a bundle address that 404s, or a build that
 * asks for signed artifacts without the key to sign them.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { FEED, MAC_TARGETS, buildConfig, buildFeed } from "./mac-updates.mjs"

test("a build with no key is the plain app, which doesn't update itself", () => {
  assert.deepEqual(buildConfig(undefined), {})
  assert.deepEqual(buildConfig("  "), {})
  assert.deepEqual(
    buildConfig(undefined, { artifacts: true }),
    {},
    "no unsigned update bundle asked for",
  )
})

test("a key brings the feed, and only a release asks for the signed bundle", () => {
  const plain = buildConfig("KEY\n")
  assert.deepEqual(plain.plugins.updater, { pubkey: "KEY", endpoints: [FEED] })
  assert.equal(plain.bundle, undefined)
  assert.equal(buildConfig("KEY", { artifacts: true }).bundle.createUpdaterArtifacts, true)
})

test("the feed is the newest release's latest.json, on HTTPS", () => {
  // The updater refuses plain HTTP in a release build, and `latest/download` follows whichever
  // release is newest, which is why a release that didn't move the app copies the feed forward.
  assert.equal(
    FEED,
    "https://github.com/gotsfather/hermesgots/releases/latest/download/latest.json",
  )
})

test("one universal bundle answers both kinds of Mac", () => {
  const feed = buildFeed({
    version: "0.2.0",
    tag: "v2026.12.24",
    bundle: "Gots_0.2.0_universal.app.tar.gz",
    signature: "SIG\n",
    date: new Date("2026-12-24T10:00:00Z"),
  })
  assert.equal(feed.version, "0.2.0")
  assert.equal(feed.pub_date, "2026-12-24T10:00:00.000Z")
  assert.deepEqual(Object.keys(feed.platforms), MAC_TARGETS)
  for (const target of MAC_TARGETS) {
    assert.deepEqual(feed.platforms[target], {
      url: "https://github.com/gotsfather/hermesgots/releases/download/v2026.12.24/Gots_0.2.0_universal.app.tar.gz",
      signature: "SIG",
    })
  }
})

test("a feed without its signature is refused, since the updater would refuse every Mac", () => {
  assert.throws(() =>
    buildFeed({ version: "0.2.0", tag: "v2026.12.24", bundle: "b.tar.gz", signature: "" }),
  )
})

test("the shell registers the updater only when the build carries its config", () => {
  const update = readFileSync(new URL("../src-tauri/src/update.rs", import.meta.url), "utf8")
  assert.match(update, /contains_key\("updater"\)/)
  const lib = readFileSync(new URL("../src-tauri/src/lib.rs", import.meta.url), "utf8")
  assert.match(lib, /update::start\(app\.handle\(\)\)/, "started at boot, not only declared")
})
