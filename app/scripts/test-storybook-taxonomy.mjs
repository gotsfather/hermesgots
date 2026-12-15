/**
 * Storybook's sidebar as a design system's layers: `src/stories/taxonomy.ts` says which tier each
 * story file sits in, and `.storybook/preview.tsx` sorts the sidebar into those sections. Storybook
 * reads that order out of the source with a parser of its own, so this test asks that parser — not a
 * copy of it — and keeps the order it finds and the taxonomy agreeing: a story cannot open a section
 * of its own, and a retitled one cannot drift back to the ad-hoc `UI/` and `Components/` prefixes.
 */
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

import { getStorySortParameter } from "storybook/internal/csf-tools"

import { FEATURES, REDESIGN_TIERS, TIERS } from "../src/stories/taxonomy.ts"

const SRC = fileURLToPath(new URL("../src/", import.meta.url))
const PREVIEW = fileURLToPath(new URL("../.storybook/preview.tsx", import.meta.url))

/** Every story file under `src/`, which is where a story sits beside its component. */
const files = readdirSync(SRC, { recursive: true })
  .filter((rel) => rel.endsWith(".stories.tsx"))
  .map((rel) => join(SRC, rel))

/** The title a story file gives its meta, before the stories it exports. */
function titleOf(path) {
  const text = readFileSync(path, "utf8")
  const meta = text.slice(text.indexOf("const meta"), text.indexOf("export default meta"))
  const found = /title:\s*"([^"]+)"/.exec(meta)
  assert.ok(found, `${path} declares no title in its meta`)
  return found[1]
}

/** The storySort order, as Storybook's own parser reads it out of `preview.tsx`. */
function order() {
  const parameter = getStorySortParameter(readFileSync(PREVIEW, "utf8"))
  assert.ok(parameter, "preview.tsx declares no storySort parameter that Storybook can read")
  return parameter.order
}

/**
 * The sections the sidebar draws. An array in the order sorts the children of the section before
 * it, as `Redesign`'s own ladder does, so only the strings are sections.
 */
function sections() {
  return order().filter((entry) => typeof entry === "string")
}

test("every story is titled under the tier the taxonomy gives its file", () => {
  assert.ok(files.length > 0, "no story files were found under src/")
  for (const path of files) {
    const name = basename(path, ".stories.tsx")
    const tier = TIERS[name]
    assert.ok(tier, `${name}.stories.tsx has no tier in src/stories/taxonomy.ts`)
    const title = titleOf(path)
    assert.ok(
      title === tier || title.startsWith(`${tier}/`),
      `${name}.stories.tsx is titled "${title}", which does not sit under its tier, ${tier}`,
    )
  }
})

test("every tier names a story file that exists and a section the sidebar draws", () => {
  const drawn = sections()
  for (const [name, tier] of Object.entries(TIERS)) {
    assert.ok(
      drawn.includes(tier),
      `${name} is filed under ${tier}, which the sidebar does not draw`,
    )
    assert.ok(
      files.some((path) => basename(path, ".stories.tsx") === name),
      `${name}.stories.tsx is filed in the taxonomy but is not in the tree`,
    )
  }
})

test("the ladder comes before the app's own pieces", () => {
  assert.deepEqual(sections(), ["Foundations", "Atoms", "Molecules", "App", "Redesign"])
})

test("the redesign keeps a ladder of its own, and every redesign story sits on one of its rungs", () => {
  const all = order()
  const redesign = all.indexOf("Redesign")
  assert.deepEqual(all[redesign + 1], REDESIGN_TIERS)
  // Sections are read as the strings alone, so a stray nested order anywhere else would pass the
  // test above unseen: the ladder after Redesign is the only array the order may hold.
  const nested = all.flatMap((entry, i) => (Array.isArray(entry) && i !== redesign + 1 ? [i] : []))
  assert.deepEqual(
    nested,
    [],
    "preview.tsx's storySort order holds a nested order outside Redesign",
  )
  for (const path of files) {
    if (TIERS[basename(path, ".stories.tsx")] !== "Redesign") continue
    const rung = titleOf(path).split("/")[1]
    assert.ok(
      REDESIGN_TIERS.includes(rung),
      `${basename(path)} is titled under Redesign/${rung}, which is not one of ${REDESIGN_TIERS.join(", ")}`,
    )
  }
})

test("the app's stories are grouped by the features the taxonomy declares", () => {
  const drawn = files
    .filter((path) => TIERS[basename(path, ".stories.tsx")] === "App")
    .map((path) => titleOf(path).split("/")[1])
  assert.deepEqual([...new Set(drawn)].sort(), [...FEATURES].sort())
})
