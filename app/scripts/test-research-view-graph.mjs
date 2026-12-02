// A delivered mission is drawn by the modules under src/components/research-view and the model in
// src/lib/research-model.ts. A page that draws one for a stranger (the share page) imports them and
// nothing else, so nothing they reach may read the device or call a host: a bug there could
// otherwise reach the app's stored bots and keys. This walks their static imports, as the bundler
// would, and fails on any path into the database, the vault, the account or a host client.
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const SRC = join(APP, "src")
const VIEWS = join(SRC, "components/research-view")
const SHARE = join(SRC, "share")

/** Modules and packages that hold the user's data or reach a host. */
const FORBIDDEN_MODULES = [
  "lib/db.ts",
  "lib/hermes.ts",
  "lib/research.ts",
  "lib/vault.ts",
  "lib/account.ts",
  "lib/native-account.ts",
  "lib/sync.ts",
  "lib/live.ts",
  "lib/registry.ts",
]
const FORBIDDEN_PACKAGES = ["dexie", "dexie-react-hooks", "@netlify/identity"]

/** Every module a file imports at run time: `import type` and type-only specifiers are erased. */
export function runtimeImports(source) {
  const out = []
  const pattern =
    /^\s*(import|export)\s+([\s\S]*?)\s+from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gm
  for (const match of source.matchAll(pattern)) {
    if (match[4]) {
      out.push(match[4])
      continue
    }
    const clause = match[2]
    if (/^type\s/.test(clause)) continue
    const braces = clause.match(/\{([\s\S]*)\}/)
    const rest = clause
      .replace(/\{[\s\S]*\}/, "")
      .replace(/,/g, "")
      .trim()
    if (braces && !rest) {
      const names = braces[1]
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean)
      if (names.length && names.every((name) => name.startsWith("type "))) continue
    }
    out.push(match[3])
  }
  return out
}

function resolveLocal(from, spec) {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : resolve(dirname(from), spec)
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ]
  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile())
}

/** Each module the entries reach, with the chain that reached it. */
export function walk(entries) {
  const seen = new Map(entries.map((entry) => [entry, [entry]]))
  const packages = new Map()
  const queue = [...entries]
  while (queue.length) {
    const file = queue.shift()
    const chain = seen.get(file)
    for (const spec of runtimeImports(readFileSync(file, "utf8"))) {
      if (spec.startsWith("@/") || spec.startsWith(".")) {
        const target = resolveLocal(file, spec)
        if (!target || seen.has(target)) continue
        seen.set(target, [...chain, target])
        queue.push(target)
      } else {
        const name = spec.startsWith("@")
          ? spec.split("/").slice(0, 2).join("/")
          : spec.split("/")[0]
        if (!packages.has(name)) packages.set(name, [...chain, spec])
      }
    }
  }
  return { modules: seen, packages }
}

const show = (chain) => chain.map((file) => relative(APP, file)).join(" → ")

test("a type-only import is no run-time edge, and a value import is", () => {
  assert.deepEqual(runtimeImports('import type { A } from "@/lib/db"\n'), [])
  assert.deepEqual(runtimeImports('import { type A, type B } from "@/lib/db"\n'), [])
  assert.deepEqual(runtimeImports('import { type A, b } from "@/lib/db"\n'), ["@/lib/db"])
  assert.deepEqual(runtimeImports('import x from "dexie"\nimport "./side.css"\n'), [
    "dexie",
    "./side.css",
  ])
  assert.deepEqual(runtimeImports('export * from "@/lib/research-model"\n'), [
    "@/lib/research-model",
  ])
})

const sources = (dir) =>
  readdirSync(dir)
    .filter((name) => name.endsWith(".tsx") || name.endsWith(".ts"))
    .map((name) => join(dir, name))

function assertClean(entries) {
  const { modules, packages } = walk(entries)
  for (const forbidden of FORBIDDEN_MODULES) {
    const chain = modules.get(join(SRC, forbidden))
    assert.equal(chain, undefined, chain && `reaches ${forbidden}: ${show(chain)}`)
  }
  for (const forbidden of FORBIDDEN_PACKAGES) {
    const chain = packages.get(forbidden)
    assert.equal(chain, undefined, chain && `reaches ${forbidden}: ${show(chain.slice(0, -1))}`)
  }
}

test("the delivered research views reach no database, vault, account or host client", () => {
  const entries = [join(SRC, "lib/research-model.ts"), ...sources(VIEWS)]
  assert.ok(entries.length >= 6, "the views and the model are where this test looks")
  assertClean(entries)
})

test("the share page reaches no database, vault, account or host client", () => {
  const entries = sources(SHARE)
  assert.ok(
    entries.some((file) => file.endsWith("main.tsx")),
    "the share page's entry is where this test looks",
  )
  assertClean(entries)
})
