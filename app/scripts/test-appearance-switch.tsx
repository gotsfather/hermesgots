/**
 * The switches under Appearance: each row with its title and its line, the state it ships in, the
 * write it makes, and the one difference between them — the three that follow the account through
 * `saveAppearance` move its clock, while Send on Enter stays on this device and moves nothing
 * (ADR 0078). Plus the retired Fold thinking switch staying gone from the section, and the Chat
 * list's own runs switch — a control outside this section — proved to ride the same record.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { AppearanceSettings } from "@/components/settings/appearance"
import {
  APPEARANCE_FIELDS,
  adoptAppearance,
  db,
  DEFAULT_SETTINGS,
  getSettings,
  saveAppearance,
  type Settings,
} from "@/lib/db"
import { syncedAppearance } from "@/lib/sync"

import { click, find, json, missing, mount, seedSettings, text, until } from "./component-kit.tsx"

interface Switch {
  id: string
  title: string
  subtitle: string
  /** The field in the settings row, which is also what a seed writes. */
  field: keyof Settings
  shipped: boolean
  /** True when the switch is this device's own, so a change moves no appearance clock. */
  local?: boolean
}

const SWITCHES: Switch[] = [
  {
    id: "show-thoughts",
    title: "Show thoughts",
    subtitle: "Read what the bot worked out, inside its work row",
    field: "showThoughts",
    shipped: true,
  },
  {
    id: "steer-by-default",
    title: "Steer by default",
    subtitle: "Messages sent mid-reply go straight to it",
    field: "steerByDefault",
    shipped: false,
  },
  {
    id: "send-on-enter",
    title: "Send on Enter",
    subtitle: "Enter sends the message instead of starting a new line",
    field: "sendOnEnter",
    shipped: false,
    local: true,
  },
  {
    id: "break-reminders",
    title: "Take-a-break reminders",
    subtitle: "Remind me to put the phone away while a task runs",
    field: "breakReminders",
    shipped: true,
  },
  {
    id: "nav-shortcuts",
    title: "Navigation shortcuts",
    subtitle: "Alt+1 to Alt+9 start a new chat with that bot",
    field: "navShortcuts",
    shipped: false,
  },
]

const rowOf = (one: Switch) => find(`label[for='${one.id}']`)
const switchOf = (one: Switch) => find(`label[for='${one.id}'] [data-slot='switch']`)
const checked = (element: Element | null) => element?.getAttribute("aria-checked") === "true"
const stored = async (one: Switch) => {
  const saved = (await db.settings.get("settings")) as Record<string, unknown> | undefined
  return saved?.[one.field]
}

/** The section on its own, over a seeded device, on a bot with no host to ask anything of. */
async function appearance(settings: Partial<Omit<Settings, "id">>, body: () => Promise<void>) {
  globalThis.fetch = (async () =>
    json({ error: { message: "no route" } }, 404)) as unknown as typeof globalThis.fetch
  await db.profiles.clear()
  await seedSettings(settings)
  await mount(<AppearanceSettings />, body)
}

test("every switch draws its title, its line and the state it ships in", async () => {
  await appearance({}, async () => {
    for (const one of SWITCHES) {
      const row = rowOf(one)
      assert.ok(row, `${one.title} is on the screen`)
      assert.match(row.textContent ?? "", new RegExp(one.title), `${one.title} is titled`)
      assert.ok(row.textContent?.includes(one.subtitle), `${one.title} carries its line`)
      assert.equal(checked(switchOf(one)), one.shipped, `${one.title} ships as it says`)
    }
  })
})

test("they are one group of rows, in the section's order", async () => {
  await appearance({}, async () => {
    const group = rowOf(SWITCHES[0])?.parentElement
    assert.ok(group, "the switches sit in a group")
    for (const one of SWITCHES)
      assert.ok(group.querySelector(`label[for='${one.id}']`), `${one.title} is in it`)
  })
})

test("flipping one writes this device's row, and only the local one leaves the clock alone", async () => {
  // Seeded a moment out of the past, so "the clock moved" is a fact about the write and not about two
  // clicks landing in the same millisecond.
  const THEN = 1
  await appearance({ appearanceAt: THEN }, async () => {
    for (const one of SWITCHES) {
      const before = (await db.settings.get("settings"))?.appearanceAt ?? THEN
      await click(switchOf(one))
      const wanted = !one.shipped
      await until(async () => (await stored(one)) === wanted, `${one.title}'s setting`)
      assert.equal(await stored(one), wanted, `${one.title} is held on the device`)
      assert.equal(checked(switchOf(one)), wanted, `${one.title} reads back what it wrote`)

      const after = (await db.settings.get("settings"))?.appearanceAt ?? THEN
      if (one.local)
        assert.equal(after, before, `${one.title} moves no clock, so the account never carries it`)
      else
        assert.ok(
          after > before,
          `${one.title} moved the clock its neighbours share, so the account carries it`,
        )
    }
  })
})

test("seeded on, each switch reads on", async () => {
  const on = Object.fromEntries(SWITCHES.map((one) => [one.field, true]))
  await appearance(on as Partial<Omit<Settings, "id">>, async () => {
    for (const one of SWITCHES) assert.equal(checked(switchOf(one)), true, `${one.title} is on`)
  })
})

test("the retired Fold thinking switch draws no row", async () => {
  await appearance({}, async () => {
    assert.ok(missing("label[for='fold-thinking']"), "its row is gone from the section")
    assert.doesNotMatch(text(), /Fold thinking/, "and nothing on the screen names the switch")
    assert.ok(rowOf(SWITCHES[0]), "the switches that follow the account are still drawn")
  })
})

/**
 * The Chat list's runs switch is not one of the rows above — it lives on the list's own bar, not in
 * this section — but it is the same kind of choice, and this is where the suite says so: the account
 * carries it rather than the device, so hiding a run hides it everywhere (G6).
 *
 * The contrast is Send on Enter, the one switch beside it that really is this device's: it is absent
 * from the record and unmoved by a record adopted here.
 */
test("the Chat list's runs switch rides the appearance record, not the device", async () => {
  await db.profiles.clear()
  await seedSettings({})

  // It is one of the fields the account carries, and it ships shown.
  assert.ok(
    (APPEARANCE_FIELDS as readonly string[]).includes("routineRuns"),
    "the account's fields name the runs switch",
  )
  assert.equal(DEFAULT_SETTINGS.routineRuns, true, "and it ships showing the runs")

  // A press writes this device's row through the appearance clock every account field shares.
  await saveAppearance({ routineRuns: false })
  const saved = await getSettings()
  assert.equal(saved.routineRuns, false, "held in the settings row")
  assert.ok((saved.appearanceAt ?? 0) > 0, "and the clock moved, so sync carries it")

  // The record sync sends names it: the one place a field that crosses devices is spelled.
  const record = syncedAppearance(saved).appearance
  assert.equal(record.value.routineRuns, false, "the account's record carries the choice")
  assert.equal(record.at, saved.appearanceAt, "at the clock the row holds")

  // A second device adopts that record the way sync does, and hides the runs too — while the switch
  // that is its own, Send on Enter, is left exactly as that device had it.
  await seedSettings({ sendOnEnter: true })
  await adoptAppearance(record.value, record.at)
  const second = await getSettings()
  assert.equal(second.routineRuns, false, "a device adopting the record hides the runs as well")
  assert.equal(second.appearanceAt, record.at, "clock and all")
  assert.equal(second.sendOnEnter, true, "and this device's own switch was never the record's")

  // A record written before the field existed names the other members alone, and adopting it leaves
  // the runs shown: a record without it reads as shown, with nothing migrated to say so.
  await seedSettings({})
  await adoptAppearance({ navShortcuts: true, steerByDefault: true }, 9)
  const older = await getSettings()
  assert.equal(older.routineRuns, true, "a record without the field reads as shown")
  assert.equal(older.navShortcuts, true, "with the members it does name taken as they are")
})
