/**
 * Storybook's sidebar as a design system's layers (`src/stories/taxonomy.ts`): every story is told
 * where it sits, so a new story cannot open a section of its own and a retitled one cannot drift back
 * to the ad-hoc `UI/` and `Components/` prefixes the taxonomy replaced.
 */
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"

import { SECTIONS, TIERS } from "../src/stories/taxonomy.ts"

const SRC = fileURLToPath(new URL("../src/", import.meta.url))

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

test("every tier names a section and a story file that exists", () => {
  for (const [name, tier] of Object.entries(TIERS)) {
    assert.ok(SECTIONS.includes(tier), `${name} is filed under ${tier}, which is not a section`)
    assert.ok(
      files.some((path) => basename(path, ".stories.tsx") === name),
      `${name}.stories.tsx is filed in the taxonomy but is not in the tree`,
    )
  }
})

test("the sections are the ladder, then the app's own pieces", () => {
  assert.deepEqual([...SECTIONS], [
    "Foundations",
    "Atoms",
    "Molecules",
    "Characters",
    "Charm",
    "Screens",
    "Thread",
  ])
})
