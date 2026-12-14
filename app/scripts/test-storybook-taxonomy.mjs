/**
 * Storybook's sidebar as a design system's layers: `src/stories/taxonomy.ts` says which tier each
 * story file sits in, and `.storybook/preview.tsx` sorts the sidebar into those sections. Storybook
 * reads that order out of the source, so the two files cannot share one constant — this test keeps
 * them agreeing, so a new story cannot open a section of its own and a retitled one cannot drift back
 * to the ad-hoc `UI/` and `Components/` prefixes the taxonomy replaced.
 */
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

import { FEATURES, TIERS } from "../src/stories/taxonomy.ts"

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

/** The order `preview.tsx` sorts the sidebar by, as the literal Storybook parses out of the source. */
function storySortOrder() {
  const text = readFileSync(PREVIEW, "utf8")
  const at = text.indexOf("order: [")
  assert.ok(at > 0, "preview.tsx declares no storySort order")
  let depth = 0
  let end = -1
  for (let index = text.indexOf("[", at); index < text.length; index += 1) {
    if (text[index] === "[") depth += 1
    else if (text[index] === "]") {
      depth -= 1
      if (depth === 0) {
        end = index + 1
        break
      }
    }
  }
  assert.ok(end > 0, "the storySort order is not a closed array")
  return JSON.parse(text.slice(text.indexOf("[", at), end).replace(/,\s*]/g, "]"))
}

/** A section's name, whether it is listed bare or with its children after it. */
const nameOf = (one) => (Array.isArray(one) ? one[0] : one)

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
  const sections = storySortOrder().map(nameOf)
  for (const [name, tier] of Object.entries(TIERS)) {
    assert.ok(sections.includes(tier), `${name} is filed under ${tier}, which the sidebar does not draw`)
    assert.ok(
      files.some((path) => basename(path, ".stories.tsx") === name),
      `${name}.stories.tsx is filed in the taxonomy but is not in the tree`,
    )
  }
})

test("the ladder comes before the app's own pieces", () => {
  assert.deepEqual(storySortOrder().map(nameOf), ["Foundations", "Atoms", "Molecules", "App"])
})

test("the app's stories are grouped by the features the taxonomy declares", () => {
  const drawn = files
    .filter((path) => TIERS[basename(path, ".stories.tsx")] === "App")
    .map((path) => titleOf(path).split("/")[1])
  assert.deepEqual([...new Set(drawn)].sort(), [...FEATURES].sort())
})
