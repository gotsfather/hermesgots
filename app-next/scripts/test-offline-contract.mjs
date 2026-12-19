/**
 * The offline contract covers the app (ADR 0291): every place the shell draws, every module that
 * asks a host, and every asset group the build names has a row in `src/lib/offline-contract.ts`, and
 * the page beside it lists each row and its contract. A place is read off the `Place` union, a host
 * read off the call a module makes, and an asset group off `vite.config.ts` and the mermaid chunk
 * rule, so a screen or a read added without a contract fails here rather than on a plane.
 */
import assert from "node:assert/strict"
import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"
import test from "node:test"

import { MERMAID } from "../src/lib/mermaid-chunks.ts"
import { OFFLINE_CONTRACT } from "../src/lib/offline-contract.ts"

const root = path.join(import.meta.dirname, "..")
const read = (file) => readFileSync(path.join(root, file), "utf8")

/** Every file under `src` that asks a host: one that goes through the plugin's calls or the one host
 *  request (`plugin-request.ts`), one that asks a Hermes route of its own through the seam in
 *  `net-watch.ts`, and one that reaches for `fetch` itself — which is how a read escaped every
 *  screen's offline behaviour before. A local function that happens to be called `ask` is no host
 *  read, so the import is what counts, never the word. */
const HOST_CALL =
  /\b(?:pluginCall|pluginFetch|pluginBlob|pluginUpload|pluginRequest|hostRequest)\s*[<(]/
const ASKS_SEAM = /\bask\b[^}]*\}\s*from\s*"[^"]*net-watch(?:\.ts)?"/
const FETCHES = /(^|[^.\w])fetch\s*\(/
/** The seam itself, which defines the call rather than making one. */
const THE_SEAM = "src/lib/net-watch.ts"
/** Files whose `fetch` is not a bot's host being asked: the site's own functions, the app's own
 *  origin, a picture's signed address, a host's address being tried before it is linked. */
const NOT_A_HOST_READ = new Set([
  "src/lib/account.ts",
  "src/lib/legacy-netlify.ts",
  "src/lib/media-cache.ts",
  "src/lib/model-catalog.ts",
  "src/lib/share.ts",
  "src/screens/host-detail-place.tsx",
])

function sources(dir) {
  const found = []
  for (const entry of readdirSync(path.join(root, dir))) {
    const rel = `${dir}/${entry}`
    if (statSync(path.join(root, rel)).isDirectory()) found.push(...sources(rel))
    else if (/\.tsx?$/.test(entry)) found.push(rel)
  }
  return found
}

const asksAHost = (file) => {
  const text = read(file)
  return HOST_CALL.test(text) || ASKS_SEAM.test(text) || FETCHES.test(text)
}

const hostReads = sources("src")
  .filter((file) => file !== THE_SEAM && !NOT_A_HOST_READ.has(file) && asksAHost(file))
  .sort()

/** The places the shell draws, off the union `components/places.ts` declares. */
const places = () => {
  const union = /export type Place\s*=([^\n]+)/.exec(read("src/components/places.ts"))[1]
  return [...union.matchAll(/"([a-z-]+)"/g)].map((one) => one[1])
}

/** The precache's glob, as the worker is configured with it. */
const precache = /globPatterns:\s*\[([^\]]+)\]/.exec(read("vite.config.ts"))[1]
const precacheGlob = /"([^"]+)"/.exec(precache)[1]

/** The canvas compiler's chunk prefix, as the build names it. */
const canvasCss = /const CANVAS_CSS = "([^"]+)"/.exec(read("vite.config.ts"))[1]

const described = () => read("docs/offline-contract.md")

test("every place the shell draws has a contract", () => {
  const drawn = places()
  assert.ok(drawn.length >= 5, "the place union was read")
  for (const place of drawn) {
    const row = OFFLINE_CONTRACT.find((one) => one.item === place)
    assert.ok(row, `the place ${place} has no row in the offline contract`)
    assert.equal(row.kind, "place", `${place} is filed as a ${row.kind}`)
  }
})

test("every module that asks a host has a contract", () => {
  assert.ok(hostReads.length > 20, `the host reads were found (${hostReads.length})`)
  for (const file of hostReads) {
    const row = OFFLINE_CONTRACT.find((one) => one.item === file)
    assert.ok(row, `${file} asks a host and has no row in the offline contract`)
    assert.equal(row.kind, "host-read", `${file} is filed as a ${row.kind}`)
  }
})

test("every asset group the build names has a contract", () => {
  for (const group of [precacheGlob, MERMAID, canvasCss]) {
    const row = OFFLINE_CONTRACT.find((one) => one.item === group)
    assert.ok(row, `the asset group ${group} has no row in the offline contract`)
    assert.equal(row.kind, "asset", `${group} is filed as a ${row.kind}`)
  }
})

test("no row names something the app does not have", () => {
  const drawn = new Set(places())
  for (const row of OFFLINE_CONTRACT) {
    if (row.kind === "place") assert.ok(drawn.has(row.item), `${row.item} is not a place`)
    if (row.kind === "host-read")
      assert.ok(hostReads.includes(row.item), `${row.item} asks no host`)
    assert.ok(row.note.trim().length > 20, `${row.item} carries no note`)
  }
})

test("each row is on the page beside it, with the contract it holds", () => {
  const page = described()
  for (const row of OFFLINE_CONTRACT) {
    const line = new RegExp(
      `^\\| \`${row.item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\` \\| ${row.contract} \\|`,
      "m",
    )
    assert.ok(line.test(page), `${row.item} is not on the offline contract page as ${row.contract}`)
  }
  const listed = page.match(/^\| `[^`]+` \| (?:cached|local|online-only) \|/gm) ?? []
  assert.equal(listed.length, OFFLINE_CONTRACT.length, "the page lists no row of its own")
})
