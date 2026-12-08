/**
 * Routines are one screen for every bot, at `/routines`: it draws each enabled bot's jobs and their
 * runs in bot-name order, under one bar whose `…` menu holds one Refresh for them all (G2, G3, G6),
 * and the menu beside it switches the same jobs to an agenda of the days they run on. A bot's own
 * address, `/b/<bot>/routines`, is a doorway onto that screen, landing it with that bot's heading
 * open for the visit and writing none of the fold the reader left (G10).
 *
 * The boundary is Hermes's own: each bot's Host answers `/api/jobs` and the plugin's
 * `/cron/runs`, so the screen is driven through the reads it really makes.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router"

import { BotRoutinesRoute } from "@/App"
import { APPEARANCE_FIELDS, db } from "@/lib/db"
import { connectionKey } from "@/lib/connection"
import { noteChange } from "@/lib/live"
import { setFold } from "@/lib/routine-folds"
import { setRoutineView } from "@/lib/routine-view"
import { forgetRoutineReads } from "@/lib/routine-reads"
import { SideChatsPage } from "@/routes/side-chats"
import { RoutinesScreen } from "@/routes/routines"

import {
  Path,
  absentText,
  botProfile,
  click,
  find,
  findAll,
  findText,
  json,
  missing,
  mount,
  path,
  seedSettings,
  settle,
  text,
  until,
  wordsOf,
} from "./component-kit.tsx"
import { spyToaster } from "./toaster-spy.ts"

const BOT_A = botProfile("routine-a", { id: "bot-a", name: "Mainly", hermesProfile: "default" })
const BOT_B = botProfile("routine-b", { id: "bot-b", name: "Otherly", hermesProfile: "other" })
/** A bot whose jobs cover the four states the pills filter by. */
const BOT_C = botProfile("routine-c", { id: "bot-c", name: "Stately", hermesProfile: "states" })
/** A bot whose one job the host stores with no name of its own. */
const BOT_D = botProfile("routine-d", { id: "bot-d", name: "Nameless", hermesProfile: "nameless" })
/** A bot whose host has no cron at all: it refuses every read of `/api/jobs`. */
const BOT_E = botProfile("routine-e", { id: "bot-e", name: "Cronless", hermesProfile: "cronless" })
/** A bot whose host has cron and no routines: the empty list is the one that offers to fill it. */
const BOT_F = botProfile("routine-f", { id: "bot-f", name: "Emptily", hermesProfile: "empty" })
/**
 * A bot with a healthy job and a paused one, and nothing failing: under Healthy its count follows the
 * pill while its heading still says Paused for the bot's whole set.
 */
const BOT_G = botProfile("routine-g", { id: "bot-g", name: "Dozily", hermesProfile: "dozy" })
/** A bot whose server serves Hermes's jobs route and has no Gots plugin: the runs route 404s. */
const BOT_H = botProfile("routine-h", {
  id: "bot-h",
  name: "Pluglessly",
  hermesProfile: "plugless",
})
/** A bot whose jobs are real expressions, so the agenda has days to lay out. */
const BOT_I = botProfile("routine-i", { id: "bot-i", name: "Agendaly", hermesProfile: "agenda" })

interface Host {
  jobs: unknown[]
  runs: Record<string, unknown[]>
  /** The status a host that cannot serve cron answers `/api/jobs` with. */
  refuses?: number
  /** Whether the host has no Gots plugin at all: its runs route answers 404. */
  pluginless?: boolean
}

/** What each bot's Host answers: one job, and one run of it. */
const HOSTS: Record<string, Host> = {
  "routine-a.test": {
    jobs: [
      {
        id: "job-morning",
        name: "Morning watch",
        schedule_display: "Every day at 7:00",
        enabled: true,
      },
    ],
    runs: {
      "job-morning": [
        {
          id: "run-morning-1",
          job_id: "job-morning",
          status: "completed",
          started_at: "2026-11-08T07:00:00Z",
          finished_at: "2026-11-08T07:00:12Z",
          delivery_outcome: "delivered",
        },
      ],
    },
  },
  // A bot whose one job is failing by its last run, and healthy by nothing else: the pill that keeps
  // it and the pill that empties this bot are one and the same.
  "routine-b.test": {
    jobs: [
      {
        id: "job-night",
        name: "Night audit",
        schedule_display: "Every night at 23:00",
        enabled: true,
        last_status: "error",
      },
    ],
    runs: {
      "job-night": [
        {
          id: "run-night-1",
          job_id: "job-night",
          status: "failed",
          started_at: "2026-11-08T23:00:00Z",
          finished_at: "2026-11-08T23:00:04Z",
          error: "The model provider didn't respond.",
        },
      ],
    },
  },
  // One job of each state the pills name: healthy, paused, failing by its streak, and failing by the
  // delivery of its last run rather than by the run itself.
  "routine-c.test": {
    jobs: [
      { id: "job-ok", name: "Tide watch", schedule_display: "Every day at 6:00", enabled: true },
      { id: "job-paused", name: "Wind watch", schedule_display: "Every hour", enabled: false },
      {
        id: "job-streak",
        name: "Fog watch",
        schedule_display: "Every 5 minutes",
        enabled: true,
        failure_streak: 3,
      },
      {
        id: "job-delivery",
        name: "Rain watch",
        schedule_display: "Every day at 9:00",
        enabled: true,
        last_status: "delivery_failed",
      },
    ],
    runs: {},
  },
  // A job the host stores with no name of its own: its card is named by the id it is stored under.
  "routine-d.test": {
    jobs: [{ id: "job-nameless", schedule_display: "Every day at 8:00", enabled: true }],
    runs: {},
  },
  // A host whose cron the reader's server does not have: `/api/jobs` is refused with a 501.
  "routine-e.test": { jobs: [], runs: {}, refuses: 501 },
  // A host with cron and nothing scheduled in it: an empty list is a list to fill, not a refusal.
  "routine-f.test": { jobs: [], runs: {} },
  // A healthy job and a paused one, so Healthy keeps the bot and its heading still says Paused.
  "routine-g.test": {
    jobs: [
      { id: "job-dawn", name: "Dawn watch", schedule_display: "Every day at 5:00", enabled: true },
      {
        id: "job-dusk",
        name: "Dusk watch",
        schedule_display: "Every day at 21:00",
        enabled: false,
      },
    ],
    runs: {},
  },
  // A host with Hermes's jobs route and no Gots plugin: jobs answer, the runs route does not exist,
  // which the reads door draws as the plugin's install copy rather than a refusal.
  "routine-h.test": {
    jobs: [
      {
        id: "job-unread",
        name: "Unread watch",
        schedule_display: "Every day at 4:00",
        enabled: true,
      },
    ],
    runs: {},
    pluginless: true,
  },
  // Another server a bot may be re-linked to: a different job, so a re-point that re-reads is
  // visible in what the screen draws.
  "routine-z.test": {
    jobs: [
      {
        id: "job-sunset",
        name: "Sunset watch",
        schedule_display: "Every day at 18:00",
        enabled: true,
      },
    ],
    runs: {},
  },
  // A host whose jobs are real expressions and a real anchor, so the agenda has days to draw: one
  // daily job at nine, a half-hourly one, and a paused job the agenda must leave out.
  "routine-i.test": {
    jobs: [
      {
        id: "job-daily",
        name: "Morning watch",
        schedule: { kind: "cron", expr: "0 9 * * *", display: "0 9 * * *" },
        enabled: true,
      },
      {
        id: "job-dusk",
        name: "Dusk watch",
        schedule: { kind: "cron", expr: "0 21 * * *", display: "0 21 * * *" },
        enabled: false,
      },
    ],
    runs: {},
  },
}

async function seed({
  bots = [BOT_A, BOT_B],
  deleteRefuses = "",
  active = BOT_B.id,
}: {
  bots?: (typeof BOT_A)[]
  /** The sentence a host refuses a delete with, where it refuses one. */
  deleteRefuses?: string
  /** The bot the account shows as active, which no screen here reads to choose where to go. */
  active?: string
} = {}) {
  // The door's answers are this device's, so a freshly seeded one holds none: a case reads its own
  // hosts rather than the jobs another case's bots left behind. The drawing is this device's too, and
  // a case that left the agenda on would hand the next one a calendar it never asked for.
  forgetRoutineReads()
  setRoutineView("list")
  // The active bot is the one the page is *not* opened for, so the root address has to read it.
  // A page of a bot's, whose way back is its Side Chat List: Bot Chat v1's screen (ADR 0182).
  await seedSettings({ developer: true, activeProfileId: active, botChatV1: true })
  await db.profiles.clear()
  await db.profiles.bulkPut(bots)
  await db.conversations.clear()
  await db.messages.clear()
  /** The writes the page made, and the jobs a delete took, so the read after one sees them gone. */
  const writes: { method: string; path: string }[] = []
  const removed = new Set<string>()
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const host = HOSTS[url.host]
    const method = init?.method ?? "GET"
    const deleted = url.pathname.match(/\/api\/jobs\/([^/]+)$/)
    if (deleted && method === "DELETE") {
      writes.push({ method, path: url.pathname })
      if (deleteRefuses) return json({ error: deleteRefuses }, 400)
      removed.add(deleted[1])
      return json({ ok: true })
    }
    if (url.pathname.endsWith("/api/jobs"))
      return host?.refuses
        ? json({ error: { message: "Cron scheduler is not available." } }, host.refuses)
        : json({
            jobs: (host?.jobs ?? []).filter(
              (job) => !removed.has(String((job as { id?: string }).id)),
            ),
          })
    if (url.pathname.endsWith("/plugins/gots/cron/runs"))
      return host?.pluginless
        ? json({ error: { message: "Not found." } }, 404)
        : json({ object: "cron_runs", jobs: host?.runs ?? {} })
    if (url.pathname.endsWith("/plugins/gots/info")) return json({ name: "gots", features: [] })
    if (url.pathname.endsWith("/capabilities")) return json({ features: {} })
    return json({})
  }) as typeof fetch
  return writes
}

/**
 * `/routines`, the app's one screen, with a bot's routines address stepping onto it, a routine's own
 * address, a bot's list, a chat and home behind it — the table a case needs, at the entry it lands on.
 */
const oneScreen = (entry = "/routines") => (
  <MemoryRouter initialEntries={[entry]}>
    <Path />
    <Routes>
      <Route path="routines" element={<RoutinesScreen />} />
      <Route path="routines/run/:runId" element={<p data-run />} />
      <Route path="b/:profileId/routines" element={<BotRoutinesRoute />} />
      <Route path="b/:profileId/routines/:jobId" element={<p data-routine />} />
      <Route path="b/:profileId/sidechats" element={<p data-list />} />
      <Route path="c/:id" element={<p data-chat />} />
      <Route path="/" element={<p data-home />} />
    </Routes>
  </MemoryRouter>
)

/** What the entry's navigation state holds, so a case can see the visit's open spent. */
function VisitState() {
  return <p data-visit-state={JSON.stringify(useLocation().state ?? null)} />
}

/** The jobs the page draws, by the name each card carries — the order it draws them in. */
const jobNames = () => findAll("h3").map((one) => wordsOf(one))
/** One filter pill, by the word it carries. */
const pill = (label: string) => findAll("button").find((one) => wordsOf(one) === label) ?? null

/** A day as the agenda keys it: `YYYY-MM-DD` on this device's clock. */
const dayKeyOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

/** A row of a menu the bar opened, by the words it carries: a plain item or a view's radio item. */
const menuRow = (words: string) =>
  findAll('[role="menuitem"], [role="menuitemradio"]').find((one) => wordsOf(one) === words) ?? null

/** The bar's `…` menu, open: the screen's New and Refresh are kept there for every bot at once. */
async function openActions() {
  await until(async () => Boolean(find('[aria-label="Routine actions"]')), "the bar's actions menu")
  await click(find('[aria-label="Routine actions"]'))
  await until(async () => Boolean(menuRow("Refresh")), "the menu's actions")
}

/** Press one of the bar's actions, from the menu it is kept in. */
async function chooseAction(words: string) {
  await openActions()
  const row = menuRow(words)
  assert.ok(row, `the menu offers ${words}`)
  await click(row)
  await settle()
}

/** The bar's view menu, whose trigger wears the drawing that is on. */
const viewMenu = () => find('[aria-label="View: list"], [aria-label="View: agenda"]')

/** Switch the screen to one of its two drawings, from the menu beside the actions. */
async function chooseView(words: "List" | "Agenda") {
  // The menu that chose the last view finishes closing before this one opens: a trigger pressed
  // while its popup is still on screen is a press the menu swallows.
  await settle()
  await until(async () => Boolean(viewMenu()), "the bar's view menu")
  const trigger = viewMenu()
  await act(async () => {
    trigger?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true }))
    trigger?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
  })
  await settle()
  await until(async () => Boolean(menuRow(words)), `the menu's ${words} row`)
  await click(menuRow(words))
  await until(async () => !menuRow(words), "the menu to close behind the pick")
  await settle()
}

/** The bots the one screen draws a section for, by each section's own name. */
const sectionLabels = () =>
  findAll("section[aria-label]").map((one) => one.getAttribute("aria-label") ?? "")

/** A bot's heading, as its count is said — the app's own words, in the heading's count chip. */
const headingCount = (label: string) => wordsOf(find(`section[aria-label="${label}"] h2 span`))

/** Whether a heading wears a count pill at all. */
const wearsCount = (label: string) => !missing(`section[aria-label="${label}"] h2 span`)

/** A bot's list, with the one screen behind the control its own bar carries. */
const listScreen = (profileId: string) => (
  <MemoryRouter initialEntries={[`/b/${profileId}/sidechats`]}>
    <Path />
    <Routes>
      <Route path="b/:profileId/sidechats" element={<SideChatsPage />} />
      <Route path="b/:profileId/routines" element={<BotRoutinesRoute />} />
      <Route path="routines" element={<RoutinesScreen />} />
      <Route path="c/:id" element={<p data-chat />} />
    </Routes>
  </MemoryRouter>
)

test("a bot's routines draw its jobs and their runs under its own heading, and no other bot's", async () => {
  await seed()
  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Morning watch")), "the bot's routine")
    const says = (label: string, words: string) =>
      (find(`section[aria-label="${label}"]`)?.textContent ?? "").includes(words)
    assert.ok(
      says("Mainly", "Morning watch"),
      "the bot's own job, with its name, under its heading",
    )
    assert.ok(says("Mainly", "Every day at 7:00"), "its when, as the screen has always drawn it")
    assert.ok(
      find('section[aria-label="Mainly"] button[aria-label^="Succeeded, "]'),
      "its run, as the bar the screen draws, in its own section",
    )
    assert.ok(!says("Mainly", "Night audit"), "and no other bot's routine stands in it")
    assert.ok(says("Otherly", "Night audit"), "while the other bot's stands under its own heading")
    assert.ok(
      !find('section[aria-label="Mainly"] button[aria-label^="Failed, "]'),
      "with another bot's run left out of it too",
    )
  })
})

test("a job the host stores with no name is drawn by the id it is stored under", async () => {
  await seed({ bots: [BOT_D] })
  await mount(oneScreen(), async () => {
    await until(async () => Boolean(find('[aria-label="job-nameless"]')), "the nameless job's card")
    assert.deepEqual(jobNames(), ["job-nameless"], "the heading is the id the host stores it under")
    assert.ok(
      find('[aria-label="job-nameless options"]'),
      "and the card's options are named by the same word",
    )
    // A control that acts on the job names it by the same word, in the words it says.
    const said: string[] = []
    const toaster = spyToaster(said)
    try {
      await click(find('[aria-label="job-nameless options"]'))
      const run = () =>
        findAll('[role="menuitem"]').find((one) => wordsOf(one) === "Run now") ?? null
      await until(async () => Boolean(run()), "the card's options")
      await click(run())
      await until(async () => said.length > 0, "the words the control said")
      assert.deepEqual(
        said,
        ["Started “job-nameless”"],
        "and nothing is invented in a name's place",
      )
    } finally {
      toaster.restore()
    }
    await settle()
  })
})

test("the pills show each state's own jobs and hide the others'", async () => {
  await seed({ bots: [BOT_C] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 4, "the bot's jobs")
    assert.deepEqual(
      jobNames().sort(),
      ["Fog watch", "Rain watch", "Tide watch", "Wind watch"],
      "All is every job",
    )
    const states: [string, string[]][] = [
      ["Healthy", ["Tide watch"]],
      ["Paused", ["Wind watch"]],
      // One job failing by its streak, one by its last run's delivery: both are failing.
      ["Failing", ["Fog watch", "Rain watch"]],
      ["All", ["Fog watch", "Rain watch", "Tide watch", "Wind watch"]],
    ]
    for (const [label, expected] of states) {
      await click(pill(label))
      assert.deepEqual(jobNames().sort(), expected, `${label} shows its own jobs and no others`)
    }
  })
})

test("a filter with no jobs says so in the screen's own words", async () => {
  // One healthy job: three of the four pills hold nothing at all.
  await seed({ bots: [BOT_A] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 1, "the bot's job")
    await click(pill("Paused"))
    assert.deepEqual(jobNames(), [], "no job of this state is drawn")
    const sentence = find('p[role="status"]')
    assert.ok(
      findText("p", "No paused routines."),
      "and the screen says so rather than drawing a bot with nothing left",
    )
    assert.equal(sentence?.textContent, "No paused routines.", "one sentence, alone")
    assert.equal(
      sentence?.getAttribute("aria-live"),
      "polite",
      "announced as it appears, as the house's live line is",
    )
    await click(pill("Healthy"))
    assert.deepEqual(jobNames(), ["Morning watch"], "the healthy pill keeps the one job")
    absentText("p", "No healthy routines.")
  })
})

test("a host with no cron says so in its own section's words", async () => {
  await seed({ bots: [BOT_E] })
  await mount(oneScreen(), async () => {
    await until(
      async () => text().includes("Cron isn't available on this Hermes server."),
      "the section's sentence",
    )
    assert.ok(
      findText("p", "Cron isn't available on this Hermes server."),
      "the refusal is drawn where the jobs would be",
    )
    assert.ok(
      !text().includes("Cron scheduler is not available."),
      "and the app says it, not the host's own words",
    )
    assert.ok(
      !text().includes("No routines yet."),
      "and the screen does not claim the bot is empty over a refusal",
    )
    assert.deepEqual(jobNames(), [], "with no routine drawn under it")
  })
})

/**
 * A bar is its run, and a press on it opens that run's summary inside the card rather than the run
 * itself: how it ended, when it ran, how long it took, and the host's own error where it kept one.
 * The run's screen is one press further, on the panel's own icon, so a reader who only wants to know
 * how a routine has been doing never leaves the list.
 */
test("a run's bar opens its summary in the card, and the panel's icon opens the run", async () => {
  await seed()
  await mount(oneScreen(), async () => {
    const bar = find('section[aria-label="Mainly"] button[aria-label^="Succeeded, "]')
    assert.ok(bar, "the run's bar")
    await click(bar)
    assert.equal(path(), "/routines", "the press stays on the screen")
    const panel = find('[aria-label="Morning watch"] [data-slot="run-summary"]')
    assert.ok(panel, "the run's summary, inside the card that holds its bar")
    assert.ok(wordsOf(panel).includes("Succeeded"), "and it says how the run ended")
    assert.ok(wordsOf(panel).includes("Took 12s"), "how long it took, from the ledger's own clock")
    assert.equal(bar?.getAttribute("aria-expanded"), "true", "the bar it opened says so")
    // The panel stands after up to 24 bars: a keyboard reader who opened it would tab through the
    // rest of the history to reach its one control, so the panel takes the focus instead.
    assert.equal(document.activeElement, panel, "the panel takes the focus it opened with")
    assert.equal(panel.getAttribute("tabindex"), "-1", "as the stop the panel's own control follows")

    await click(find('[aria-label="Open the run"]'))
    await until(async () => path() === "/routines/run/run-morning-1", "the run's own screen")
    assert.ok(find("[data-run]"), "the address it opened is the run's, not a card's")
  })
})

/**
 * A run with no end is only "still running" when it says it is running: the ledger leaves
 * `finished_at` off a failed or unknown run too, and a failure that reads "Still running" is a lie
 * about the one thing the summary exists to say.
 */
test("a run the ledger gives no end says no duration, and never that it is still running", async () => {
  const held = HOSTS["routine-b.test"].runs
  HOSTS["routine-b.test"].runs = {
    "job-night": [
      {
        id: "run-night-2",
        job_id: "job-night",
        status: "failed",
        started_at: new Date(Date.now() - 60_000).toISOString(),
        error: "The model provider didn't respond.",
      },
    ],
  }
  try {
    await seed({ bots: [BOT_B] })
    await mount(oneScreen(), async () => {
      const bar = findAll("button").find(
        (one) => (one.getAttribute("aria-label") ?? "").startsWith("Failed, "),
      )
      assert.ok(bar, "the failed run's bar")
      await click(bar)
      const panel = find('[aria-label="Night audit"] [data-slot="run-summary"]')
      assert.ok(panel, "the run's summary")
      assert.ok(
        wordsOf(panel).includes("No duration recorded"),
        "a run with no end says so rather than guessing",
      )
      assert.ok(
        !wordsOf(panel).includes("Still running"),
        "and a failed run never reads as one still going",
      )
    })
  } finally {
    HOSTS["routine-b.test"].runs = held
  }
})

test("a failing run's summary names its error, and a second press on its bar puts it away", async () => {
  // A failed run keeps the host's error in the ledger, and that is the one thing a reader wants from
  // a summary: the panel says it without opening the transcript.
  await seed()
  await mount(oneScreen(), async () => {
    const bar = find('section[aria-label="Otherly"] button[aria-label^="Failed, "]')
    assert.ok(bar, "the failing run's bar")
    await click(bar)
    const panel = find('[aria-label="Night audit"] [data-slot="run-summary"]')
    assert.ok(panel, "the run's summary")
    assert.ok(wordsOf(panel).includes("Failed"), "named as failed")
    assert.ok(
      wordsOf(panel).includes("The model provider didn't respond."),
      "with the host's own error under it",
    )

    await click(bar)
    await until(
      async () => !find('[aria-label="Night audit"] [data-slot="run-summary"]'),
      "the summary put away by the same bar",
    )
    assert.equal(bar?.getAttribute("aria-expanded"), "false", "and the bar says it is closed")
  })
})

test("the bar's actions are one frosted circle of the bar's own size, holding New and Refresh", async () => {
  await seed()
  await mount(oneScreen(), async () => {
    await until(
      async () => Boolean(find('[aria-label="Routine actions"]')),
      "the bar's actions menu",
    )
    const trigger = find('[aria-label="Routine actions"]')
    assert.ok(
      (trigger?.className ?? "").includes("size-11"),
      "a full 44px target, like every control on the bar",
    )
    assert.ok(
      (trigger?.className ?? "").includes("bg-background/80"),
      "and frosted, so a list scrolling under it does not read through the control",
    )
    assert.ok(
      (trigger?.className ?? "").includes("border"),
      "with the outline the bar's circles wear",
    )
    await openActions()
    assert.ok(menuRow("New routine"), "the screen's New, in the menu")
    assert.ok(menuRow("Refresh"), "and its Refresh beside it")
    assert.equal(
      findAll('header button[aria-label="Refresh"], header button[aria-label="New routine"]')
        .length,
      0,
      "neither standing on the bar itself",
    )
    // Two controls on the bar, and the three-dot is the trailing one: a bar's menu is the last thing
    // on it, whatever else the screen keeps beside it.
    const controls = findAll('[data-slot="header-actions"] button')
    assert.equal(controls.length, 2, "the bar's two controls")
    assert.equal(controls[0]?.getAttribute("aria-label"), "View: list", "the view first")
    assert.equal(
      controls.at(-1)?.getAttribute("aria-label"),
      "Routine actions",
      "and the three-dot on the trailing edge",
    )
  })
})

test("the list's header carries the control that opens the bot's routines", async () => {
  // The Side Chat List's bar keeps the control onto its bot's routines, and the address it names
  // lands the one screen with this bot's heading open.
  await seed()
  await mount(listScreen(BOT_A.id), async () => {
    await until(async () => Boolean(find('header a[aria-label="Routines"]')), "the routine control")
    await click(find('header a[aria-label="Routines"]'))
    await until(
      async () => path() === "/routines",
      "the one screen in the routines address's place",
    )
    await until(async () => Boolean(findText("h3", "Morning watch")), "this bot's routines")
    assert.ok(
      find('section[aria-label="Mainly"]')?.textContent?.includes("Morning watch"),
      "the bot whose list opened it, its heading open",
    )
  })
})

test("an empty bot's section offers the one action that fills it, and it opens the create screen", async () => {
  await seed({ bots: [BOT_F] })
  await mount(oneScreen(), async () => {
    await until(async () => text().includes("No routines yet."), "the empty section's sentence")
    const offer =
      findAll('section[aria-label="Emptily"] button').find(
        (one) => wordsOf(one) === "New routine",
      ) ?? null
    assert.ok(offer, "the action that fills it, in the bot's own section")
    await click(offer)
    await until(async () => path() === `/b/${BOT_F.id}/routines/new`, "the create address")
    assert.ok(find("[data-routine]"), "the screen a routine's own address draws")
  })
})

test("New asks which bot, then opens the create form of the bot picked", async () => {
  // The active bot is the first one: a routine belongs to a bot, and the screen belongs to none, so
  // the second bot is where the pick goes and the first is where a habit of the active bot would go.
  await seed({ active: BOT_A.id })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 2, "both bots' routines")
    await openActions()
    assert.ok(menuRow("New routine"), "the bar's one New action, in its menu")
    await click(menuRow("New routine"))
    const chooser = () => find("[data-bot-chooser]")
    await until(async () => Boolean(chooser()), "the bots a routine can belong to")
    assert.equal(path(), "/routines", "and asking goes nowhere while the reader answers it")

    const rows = findAll("[data-bot-chooser] [data-bot]")
    assert.deepEqual(
      rows.map((row) => wordsOf(row)),
      ["Mainly", "Otherly"],
      "every enabled bot this device holds, by name",
    )
    assert.deepEqual(
      rows.map((row) => row.querySelector("button")?.getAttribute("aria-label") ?? ""),
      ["New routine with Mainly", "New routine with Otherly"],
      "each row saying what pressing it starts",
    )

    await click(rows[1].querySelector("button"))
    await until(
      async () => path() === `/b/${BOT_B.id}/routines/new`,
      "the picked bot's create address",
    )
    assert.ok(find("[data-routine]"), "the create screen that exists today, drawn")
    assert.ok(missing("[data-bot-chooser]"), "and the question closed behind the pick")
  })
})

test("the view menu opens one agenda from thirty days back to thirty ahead, on today, where the pills stood", async () => {
  await seed({ bots: [BOT_I, BOT_A] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 3, "the bots' routines")
    assert.ok(find('section[aria-label="Agendaly"]'), "the list draws the bot's own section")
    assert.ok(
      find('[role="group"][aria-label="Routine states"]'),
      "the state pills stand over the list",
    )

    await chooseView("Agenda")
    await until(async () => Boolean(findText("h3", "Today")), "today's heading")

    // The pills narrow the list's sections, so the agenda wears the week strip in their place.
    assert.ok(
      missing('[role="group"][aria-label="Routine states"]'),
      "no state pills over the agenda",
    )
    const week = find('[aria-label="Week"]')
    assert.ok(week, "the week strip stands in the bar")
    assert.ok(
      (week?.querySelector('[aria-pressed="true"]')?.getAttribute("aria-label") ?? "").includes(
        "today",
      ),
      "with today filled in while the list is on it",
    )

    // One list, oldest first, every day of the window standing whether or not anything runs.
    const daySections = findAll("[data-agenda-day]")
    assert.equal(daySections.length, 61, "thirty days back, today, and thirty ahead")
    const keys = daySections.map((one) => one.getAttribute("data-agenda-day") ?? "")
    const from = new Date()
    from.setHours(0, 0, 0, 0)
    from.setDate(from.getDate() - 30)
    const to = new Date(from)
    to.setDate(from.getDate() + 60)
    assert.equal(keys[0], dayKeyOf(from), "the oldest day comes first")
    assert.equal(keys.at(-1), dayKeyOf(to), "and the newest day comes last")
    assert.deepEqual([...keys].sort(), keys, "the days run in order, with no gaps and no repeats")

    // A daily routine runs on all sixty-one of them.
    const runs = findAll("button").filter((one) => wordsOf(one).includes("Morning watch"))
    assert.equal(runs.length, 61, "one row for each day it runs")
    assert.ok((runs[0].textContent ?? "").includes("Agendaly"), "a row says whose routine it is")
    // The state is a word in the row, and in its spoken name: a run still ahead is Scheduled, and no
    // dot stands beside it — the colour was never the only thing a reader could read.
    assert.equal(
      runs[0].querySelectorAll('[aria-hidden="true"]').length,
      0,
      "no dot of its own stands beside the row",
    )
    // The oldest day is behind us, and this host's ledger names no run of it: the row says so.
    assert.ok(
      (runs[0].getAttribute("aria-label") ?? "").includes("Not recorded"),
      "a time that has come with no run behind it says so, in the row's name",
    )
    // The newest day is still ahead, so its row is Scheduled rather than blamed for a missing run.
    assert.ok(
      (runs.at(-1)?.getAttribute("aria-label") ?? "").includes("Scheduled"),
      "and a time still ahead is Scheduled",
    )
    assert.ok(!text().includes("Dusk watch"), "a paused routine is not on the calendar")

    // A press on another day of the week asks the list for it, and the strip fills that day in.
    const cells = findAll('[aria-label="Week"] button')
    const another = cells.find((one) => one.getAttribute("aria-pressed") !== "true")
    assert.ok(another, "a day of the week other than the one shown")
    await click(another)
    await until(
      async () => another?.getAttribute("aria-pressed") === "true",
      "the day the reader pressed, filled in",
    )

    await chooseView("List")
    await until(async () => Boolean(find('section[aria-label="Agendaly"]')), "the list again")
    assert.ok(find('[role="group"][aria-label="Routine states"]'), "and the pills back over it")
  })
})

/**
 * The drawing is this device's record: a reader who picks the agenda comes back to the agenda on the
 * next visit, and a pick back to the list is the same record with the other value. The day the agenda
 * opens on is not part of it.
 */
test("the drawing the reader picked is this device's, and a later visit draws it again", async () => {
  setRoutineView("list")
  await seed({ bots: [BOT_I] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 2, "the bot's routines")
    assert.ok(find('section[aria-label="Agendaly"]'), "the list first")
    await chooseView("Agenda")
    await until(async () => Boolean(findText("h3", "Today")), "the agenda")
    assert.equal(
      localStorage.getItem("gots:routines-view"),
      '"agenda"',
      "the pick is written on this device alone",
    )
  })

  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Today")), "the agenda on the next visit")
    assert.ok(
      missing('[role="group"][aria-label="Routine states"]'),
      "with the pills gone, as the agenda draws it",
    )
    await chooseView("List")
    await until(
      async () => Boolean(find('section[aria-label="Agendaly"]')),
      "and the list on a pick back",
    )
    assert.equal(localStorage.getItem("gots:routines-view"), '"list"', "written the same way")
  })
})

test("a past run this device holds nothing for says so, and its pencil still opens the routine", async () => {
  await seed({ bots: [BOT_I] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 2, "the bot's routines")
    await chooseView("Agenda")
    await until(async () => Boolean(findText("h3", "Today")), "today's heading")
    const said: string[] = []
    const toaster = spyToaster(said)
    const row = findAll("button").find((one) => wordsOf(one).includes("Morning watch"))
    assert.ok(row, "a run of the bot's routine")
    await click(row)
    assert.equal(path(), "/routines", "the screen stays where the reader was")
    assert.deepEqual(said, ["That day's run isn't here."], "and says why there is nowhere to go")
    toaster.restore()

    // The pencil is the way to the routine's settings, whatever became of the run's output.
    await click(find('[aria-label="Edit Morning watch"]'))
    await until(
      async () => path() === `/b/${BOT_I.id}/routines/job-daily`,
      "the routine's own screen",
    )
    assert.ok(find("[data-routine]"), "drawn there")
  })
})

test("a past run opens the run the day holds, and a run still ahead says it hasn't happened", async () => {
  const at = new Date()
  // The routine runs at nine, so the row that holds its run is the nine o'clock one: a row is the
  // time it is drawn at, never any run of the day (see the case below).
  at.setHours(9, 0, 0, 0)
  at.setDate(at.getDate() - 2)
  const held = HOSTS["routine-i.test"].runs
  HOSTS["routine-i.test"].runs = {
    "job-daily": [
      {
        id: "run-daily-1",
        job_id: "job-daily",
        status: "completed",
        started_at: at.toISOString(),
        finished_at: new Date(at.getTime() + 12_000).toISOString(),
        delivery_outcome: "delivered",
      },
    ],
  }
  try {
    await seed({ bots: [BOT_I] })

    await mount(oneScreen(), async () => {
      await until(async () => jobNames().length === 2, "the bot's routines")
      await chooseView("Agenda")
      await until(async () => Boolean(findText("h3", "Today")), "today's heading")

      const day = find(`[data-agenda-day="${dayKeyOf(at)}"]`)
      assert.ok(day, "the day the run happened on")
      const row = [...day.querySelectorAll("button")].find(
        (one) =>
          wordsOf(one).includes("Morning watch") &&
          !(one.getAttribute("aria-label") ?? "").startsWith("Edit"),
      )
      assert.ok(row, "that day's run")
      await click(row)
      await until(async () => path() === "/routines/run/run-daily-1", "the run the day holds")
    })

    // The drawing is this device's, so this visit is already on the agenda the last one left it on.
    await mount(oneScreen(), async () => {
      await until(async () => Boolean(findText("h3", "Today")), "today's heading on the next visit")
      const tomorrow = new Date()
      tomorrow.setHours(0, 0, 0, 0)
      tomorrow.setDate(tomorrow.getDate() + 1)
      const section = find(`[data-agenda-day="${dayKeyOf(tomorrow)}"]`)
      const row = [...(section?.querySelectorAll("button") ?? [])].find((one) =>
        wordsOf(one).includes("Morning watch"),
      )
      assert.ok(row, "a run still ahead")
      const said: string[] = []
      const toaster = spyToaster(said)
      await click(row)
      assert.equal(path(), "/routines", "the screen stays where the reader was")
      assert.deepEqual(said, ["This run hasn't happened yet."], "and says why")
      toaster.restore()
    })
  } finally {
    HOSTS["routine-i.test"].runs = held
  }
})

/**
 * A row is a routine's day, drawn at the first time it runs that day: its state is how that day's
 * last run ended, and how many runs the day holds is said in the row's name. A run that started late
 * still belongs to its day, so the row never reads Not recorded because the host was slow to start.
 */
test("an agenda row says how the day's last run ended, and counts the day's runs for a reader", async () => {
  const day = new Date()
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - 1)
  const nine = new Date(day.getTime() + 9 * 3_600_000)
  // A run that started a minute and a half after the time the row is drawn at.
  const late = new Date(day.getTime() + 17 * 3_600_000 + 90_000)
  const held = HOSTS["routine-i.test"].runs
  const jobs = HOSTS["routine-i.test"].jobs
  // Twice a day, so the day is one row at nine holding two runs.
  HOSTS["routine-i.test"].jobs = jobs.map((job) =>
    job.id === "job-daily"
      ? { ...job, schedule: { kind: "cron", expr: "0 9,17 * * *", display: "0 9,17 * * *" } }
      : job,
  )
  HOSTS["routine-i.test"].runs = {
    "job-daily": [
      {
        id: "run-morning-1",
        job_id: "job-daily",
        status: "failed",
        started_at: nine.toISOString(),
        finished_at: new Date(nine.getTime() + 20_000).toISOString(),
      },
      {
        id: "run-evening-1",
        job_id: "job-daily",
        status: "completed",
        started_at: late.toISOString(),
        finished_at: new Date(late.getTime() + 20_000).toISOString(),
        delivery_outcome: "delivered",
      },
    ],
  }
  try {
    await seed({ bots: [BOT_I] })
    await mount(oneScreen(), async () => {
      await until(async () => jobNames().length === 2, "the bot's routines")
      await chooseView("Agenda")
      await until(async () => Boolean(findText("h3", "Today")), "today's heading")
      const section = find(`[data-agenda-day="${dayKeyOf(day)}"]`)
      assert.ok(section, "the day the routine ran on")
      const row = [...section.querySelectorAll("button")].find((one) =>
        wordsOf(one).includes("Morning watch"),
      )
      assert.ok(row, "the day's row for the routine")
      assert.ok(wordsOf(row).includes("Succeeded"), "which says how the day's last run ended")
      assert.ok(
        !wordsOf(row).includes("Failed"),
        "and not the ending of the run before it",
      )
      const name = row.getAttribute("aria-label") ?? ""
      assert.ok(name.includes("2 runs"), "the row's name says how many runs the day holds")
      assert.ok(!wordsOf(row).includes("2 runs"), "and the row itself says it nowhere")
    })
  } finally {
    HOSTS["routine-i.test"].runs = held
    HOSTS["routine-i.test"].jobs = jobs
  }
})

test("an agenda handed only paused routines says they do not run", async () => {
  await seed({ bots: [BOT_I] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 2, "the bot's routines")
    await click(pill("Paused"))
    await until(async () => jobNames().length === 1, "the paused routine alone")
    await chooseView("Agenda")
    await until(
      async () => text().includes("Paused routines don't run, so they aren't on the agenda."),
      "the agenda's own sentence",
    )
  })
})
test("the bar offers New only where this device holds a bot", async () => {
  await seed({ bots: [] })
  await mount(oneScreen(), async () => {
    await until(async () => text().includes("No routines yet."), "the screen's own sentence")
    await openActions()
    assert.ok(!menuRow("New routine"), "no bot to ask about means no question to ask")
    assert.ok(menuRow("Refresh"), "while Refresh, which reads none of them, still stands")
  })
})

/**
 * Delete: the card's options ask first, in the app's one destructive confirmation, and the write is
 * the official `DELETE /api/jobs/<id>` — a verb a browser may send. The card goes with the answer,
 * and a refusal stays where the reader is looking rather than disappearing into a toast.
 */
test("deleting a routine asks first and takes its card away", async () => {
  const writes = await seed()
  await mount(oneScreen(), async () => {
    const said: string[] = []
    spyToaster(said)
    await until(async () => Boolean(findText("h3", "Morning watch")), "the routine's card")
    await click(find('[aria-label="Morning watch options"]'))
    const remove = () =>
      findAll('[role="menuitem"]').find((one) => wordsOf(one) === "Delete") ?? null
    await until(async () => Boolean(remove()), "the card's Delete")
    await click(remove())

    await until(async () => text().includes("Delete this routine?"), "the confirmation")
    assert.ok(text().includes("Morning watch"), "naming the routine it takes")
    // Cancel writes nothing at all.
    const cancel = findAll("button").find((one) => wordsOf(one) === "Cancel") ?? null
    await click(cancel)
    await settle()
    assert.equal(writes.length, 0, "a cancelled delete writes nothing")

    await click(find('[aria-label="Morning watch options"]'))
    await until(async () => Boolean(remove()), "the card's Delete again")
    await click(remove())
    await until(async () => text().includes("Delete this routine?"), "the confirmation again")
    const confirm = findAll("button").find((one) => wordsOf(one) === "Delete routine") ?? null
    await click(confirm)

    await until(async () => writes.length > 0, "the delete's request")
    assert.deepEqual(writes[0], { method: "DELETE", path: "/api/jobs/job-morning" })
    await until(async () => !findText("h3", "Morning watch"), "the card gone")
    assert.ok(said.includes("Deleted “Morning watch”"), "said once, where the card was")
  })
})

/**
 * The one screen: `/routines` draws every enabled bot's routines, each under a heading naming its bot
 * and its count, in bot-name order, and the bar's one Refresh asks every bot's host again.
 */
test("the one screen draws every enabled bot's routines, in bot-name order, with each heading's count, and Refresh reads them all again", async () => {
  await seed({ bots: [BOT_A, BOT_B, BOT_C] })
  // What the screen's reads asked each host for: `/api/jobs`, counted by the host it went to.
  const reads = new Map<string, number>()
  const host = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/api/jobs")) reads.set(url.host, (reads.get(url.host) ?? 0) + 1)
    return host(input, init)
  }) as typeof fetch

  await mount(
    <MemoryRouter initialEntries={["/routines"]}>
      <Path />
      <Routes>
        <Route path="routines" element={<RoutinesScreen />} />
        <Route path="b/:profileId/routines" element={<BotRoutinesRoute />} />
        <Route path="/" element={<p data-home />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      // A redirect here would be the address stepping onto a bot's page again: fail on that rather
      // than waiting for headings that never come.
      await until(
        async () => path() !== "/routines" || findAll("section[aria-label] h2").length > 0,
        "the one screen, or a step onto a bot's page",
      )
      assert.equal(path(), "/routines", "the address is the screen, not a step onto a bot's page")

      await until(
        async () => findAll("section[aria-label] h2").length === 3,
        "a heading for every enabled bot",
      )
      await until(async () => jobNames().length === 6, "every bot's jobs")

      const sections = findAll("section[aria-label]")
      assert.deepEqual(
        sections.map((one) => one.getAttribute("aria-label")),
        ["Mainly", "Otherly", "Stately"],
        "one section per bot, in bot-name order",
      )
      const headingOf = (label: string) => {
        const heading = find(`section[aria-label="${label}"] h2`)
        return {
          names: wordsOf(heading).startsWith(label),
          count: wordsOf(heading?.querySelector("span")),
        }
      }
      for (const [label, count] of [
        ["Mainly", "1"],
        ["Otherly", "1"],
        ["Stately", "4"],
      ] as const) {
        assert.ok(headingOf(label).names, `${label}'s heading names its bot`)
        assert.equal(
          headingOf(label).count,
          count,
          `${label}'s heading counts the bot's routines, in the app's own words`,
        )
      }
      // The fold's trigger is spoken with its parts separated, not glued into one word.
      assert.equal(
        find('section[aria-label="Stately"] h2 button')?.getAttribute("aria-label"),
        "Stately, 4 routines",
        "the heading's accessible name separates its label, count and mark",
      )

      const says = (label: string, words: string) =>
        (find(`section[aria-label="${label}"]`)?.textContent ?? "").includes(words)
      // Each bot's jobs stand under its own heading and under no other's.
      assert.ok(says("Mainly", "Morning watch"), "the first bot's job under its heading")
      assert.ok(!says("Mainly", "Night audit"), "and none of another bot's")
      assert.ok(says("Otherly", "Night audit"), "the second bot's job under its heading")
      assert.ok(!says("Otherly", "Morning watch"), "and none of another bot's")
      assert.ok(says("Stately", "Tide watch"), "the third bot's jobs under its heading")

      // The app's own bar: its title, its menu where no bot leads back, the four pills under it, and
      // one Refresh for every bot.
      assert.equal(find("header h1")?.textContent, "Routines", "the bar names the screen")
      assert.ok(
        find('[aria-label="Open conversations"]'),
        "the app's menu leads it, as Code's does",
      )
      assert.equal(findAll('[data-slot="header-leading"]').length, 0, "with no bot's way back")
      assert.deepEqual(
        findAll('[role="group"][aria-label="Routine states"] button').map(wordsOf),
        ["All", "Healthy", "Paused", "Failing"],
        "the four pills stand under the bar",
      )

      const bots = [BOT_A, BOT_B, BOT_C]
      const asked = (bot: typeof BOT_A) => reads.get(new URL(bot.baseUrl).host) ?? 0
      for (const bot of bots)
        assert.ok(asked(bot) > 0, `every enabled bot's host was read: ${bot.name}`)

      const before = new Map(reads)
      await chooseAction("Refresh")
      await until(
        async () => bots.every((bot) => asked(bot) > (before.get(new URL(bot.baseUrl).host) ?? 0)),
        "every bot's host asked again by the one Refresh",
      )
    },
  )
})

/**
 * A bot's own write re-draws the screen and reads no host again (Comment Sicko): the screen's read is
 * keyed by the set of bots, not by the array the labels rebuild on every profile write. A rename is
 * the write that moves both the labels map and the ordered array without changing the set of ids, so
 * it is the one that would re-read every host if the effect were keyed by the array it was handed.
 */
test("a profile write re-draws the screen without reading a host again, from a read whose deps are honest", async () => {
  await seed({ bots: [BOT_A, BOT_B] })
  // What the screen's reads asked each host for: `/api/jobs`, counted by the host it went to.
  const reads = new Map<string, number>()
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/api/jobs")) reads.set(url.host, (reads.get(url.host) ?? 0) + 1)
    return served(input, init)
  }) as typeof fetch
  const asked = (bot: typeof BOT_A) => reads.get(new URL(bot.baseUrl).host) ?? 0

  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 2, "both bots' routines")
    const before = new Map(reads)
    assert.deepEqual(
      [BOT_A, BOT_B].map(asked),
      [1, 1],
      "each host is read once on open, and nothing asks it again by itself",
    )

    // A write to a bot's own record — a rename, which the labels map and the ordered array both
    // follow — with the set of bots unchanged: the section is drawn again under the new name...
    await act(async () => {
      await db.profiles.update(BOT_A.id, { name: "Mainly Again", updatedAt: 2 })
    })
    await until(
      async () => sectionLabels().includes("Mainly Again"),
      "the screen re-drawn for the rename",
    )
    await settle()

    // ...and no host is read again for it. The screen re-drew from a new array of bots, so this is
    // the array's identity being kept out of the read, not the screen never hearing of the write.
    for (const bot of [BOT_A, BOT_B])
      assert.equal(
        asked(bot),
        before.get(new URL(bot.baseUrl).host) ?? 0,
        `a rename reads no host again: ${bot.name}`,
      )
    assert.deepEqual(sectionLabels(), ["Mainly Again", "Otherly"], "both sections still stand")

    // The behaviour above also held under the suppression this read used to carry, so the deps are
    // what now makes it true rather than the ids key alone: pin them at the source. The effect names
    // the bots it reads along with the ids, and no suppression hides a dependency it should name.
    const source = readFileSync(new URL("../src/routes/routines.tsx", import.meta.url), "utf8")
    assert.ok(
      source.includes("[bots, botIds, askAll]"),
      "the read names the bots, the ids that decide when to read them, and the ask",
    )
    assert.ok(
      !source.includes("eslint-disable"),
      "and no suppression stands in for a dependency the effect names",
    )
  })
})

/**
 * The pills narrow every bot at once: each bot's kept set is the domain's rule over its own jobs, the
 * heading's count is that set's length, a bot the pill empties is not drawn at all, and where the
 * pill empties every bot the screen says the pill's sentence once rather than once per bot.
 */
test("a pill narrows every bot at once, its count follows the pill, a bot with nothing left is not drawn, and the screen says so once when nothing matches", async () => {
  // One bot whose only job is healthy, and one whose only job is failing: each pill keeps exactly one.
  await seed({ bots: [BOT_A, BOT_B] })
  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 2, "a section for each bot")
    await until(async () => jobNames().length === 2, "each bot's job")
    assert.deepEqual(sectionLabels(), ["Mainly", "Otherly"], "All draws every bot that answered")

    // Failing keeps the failing bot's one job, and the healthy bot — whose jobs the pill keeps none
    // of — is not drawn: no heading, no card, and the count on the drawn heading is the pill's.
    await click(pill("Failing"))
    assert.deepEqual(sectionLabels(), ["Otherly"], "Failing draws only the bot it keeps a job of")
    assert.equal(
      headingCount("Otherly"),
      "1",
      "and its heading counts what the pill leaves",
    )
    assert.ok(findText("h3", "Night audit"), "the failing bot's card")
    assert.ok(!text().includes("Morning watch"), "the emptied bot's card is not drawn")

    await click(pill("Healthy"))
    assert.deepEqual(sectionLabels(), ["Mainly"], "Healthy draws only the bot it keeps a job of")
    assert.equal(headingCount("Mainly"), "1", "with the count the pill leaves")
    assert.ok(findText("h3", "Morning watch"), "the healthy bot's card")
    assert.ok(!text().includes("Night audit"), "and the failing bot is gone, not drawn empty")

    // Paused keeps nothing anywhere: no section at all, and the pill's own sentence, once.
    await click(pill("Paused"))
    assert.deepEqual(sectionLabels(), [], "no bot is drawn when the pill keeps none of any")
    assert.equal(
      (text().match(/No paused routines\./g) ?? []).length,
      1,
      "the screen says the pill's sentence once, not once per bot",
    )
    absentText("h3", "Morning watch")
    absentText("h3", "Night audit")

    await click(pill("All"))
    assert.deepEqual(sectionLabels(), ["Mainly", "Otherly"], "All brings every bot back")
    assert.equal(headingCount("Mainly"), "1", "each heading counting its bot's whole set")
    assert.equal(headingCount("Otherly"), "1", "in the app's own words")
  })
})

test("a bot's heading counts the jobs the pill leaves, plural and all", async () => {
  // Four jobs of four states: healthy, paused, failing by its streak, failing by its delivery.
  await seed({ bots: [BOT_C] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 4, "the bot's jobs")
    assert.equal(headingCount("Stately"), "4", "All counts the bot's whole set")
    for (const [label, count] of [
      ["Healthy", "1"],
      ["Paused", "1"],
      ["Failing", "2"],
    ] as const) {
      await click(pill(label))
      assert.equal(headingCount("Stately"), count, `${label} counts what that pill leaves`)
      assert.deepEqual(sectionLabels(), ["Stately"], "and the bot is still drawn, holding jobs")
    }
  })
})

/**
 * A card wears no label for its state: whether a routine is healthy or failing is what the bars
 * under it say. A paused routine is the exception the footer carries — the slot that otherwise
 * names the next run says "Paused" instead, which is where a reader looks for what happens next.
 */
/**
 * The bars are what says a routine is failing, so a card whose runs could not be read has to say it
 * in words: the host's own record of its last run stands where the last run's time would.
 */
test("a failing routine with no run history says its last run failed", async () => {
  await seed({ bots: [BOT_C] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 4, "the bot's jobs")
    const card = find('[aria-label="Fog watch"]')
    assert.ok(card, "the failing routine's card")
    const words = (card?.textContent ?? "").replace(/\s+/g, " ").trim()
    assert.match(
      words,
      /Last run failed/,
      "the footer names the failure the bars cannot show",
    )
    assert.doesNotMatch(words, /No history yet/, "and does not call a failed routine new")
  })
})

test("a card wears no state label, and a paused routine says Paused in its footer", async () => {
  await seed({ bots: [BOT_C] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 4, "the bot's jobs")

    const healthy = find('[aria-label="Tide watch"]')
    assert.ok(healthy, "the healthy routine's card")
    assert.doesNotMatch(
      healthy?.textContent ?? "",
      /Healthy|Failing|Paused|Running|No runs yet/,
      "a healthy card says nothing about its state",
    )

    const card = find('[aria-label="Wind watch"]')
    assert.ok(card, "the paused routine's card")
    const words = (card?.textContent ?? "").replace(/\s+/g, " ").trim()
    assert.equal((words.match(/Paused/g) ?? []).length, 1, "the word stands once")
    assert.doesNotMatch(
      words,
      /Healthy|Failing|Running|No runs yet/,
      "and no state label stands beside the title",
    )
    assert.match(
      words,
      /Every hour.*No history yetPaused$/,
      "the footer's right-hand slot names the state, where a run would be named",
    )
    assert.ok(card?.textContent?.includes("Every hour"), "and the card still names its schedule")
  })
})

/**
 * A heading opens and closes, and the fold is this device's: it starts open, a press hides only that
 * bot's cards, the count and the mark stay on the closed heading, a later visit reads the fold back,
 * and the account's appearance record is neither read for it nor written by it. The mark says how
 * much of the bot's whole set is broken — Failing only where everything that runs is failing, Some
 * failing where only some are, else Paused — so the paused bot still says Paused under Healthy, whose
 * count follows the pill.
 */
test("a heading opens and closes, starts open, keeps its fold on this device and not in the account, and keeps its name and count while closed", async () => {
  localStorage.clear()
  await seed({ bots: [BOT_A, BOT_B, BOT_C, BOT_G] })
  // What the account's appearance record says before the reader touches a heading. The fold must not
  // move any of it: the record travels, and this toggle is this device's own.
  const appearanceOf = (row: Record<string, unknown> | undefined) =>
    Object.fromEntries(APPEARANCE_FIELDS.map((field) => [field, row?.[field]]))
  const appearanceBefore = appearanceOf(await db.settings.get("settings"))

  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 4, "a section for every bot")
    await until(async () => jobNames().length === 8, "every bot's jobs")
    assert.deepEqual(
      sectionLabels(),
      ["Dozily", "Mainly", "Otherly", "Stately"],
      "one section per bot, in bot-name order",
    )

    // A heading names its bot and counts its routines, and says nothing else: the status lives on
    // the cards, where it belongs to a routine rather than to the bot. Its spoken name holds the two
    // parts and no third word, whatever its bots' routines are doing.
    for (const label of ["Mainly", "Otherly", "Stately", "Dozily"])
      assert.equal(
        (find(`section[aria-label="${label}"] h2 button`)?.getAttribute("aria-label") ?? "").split(
          ", ",
        ).length,
        2,
        `${label}'s heading is its name and its count alone`,
      )
    assert.equal(
      find('section[aria-label="Dozily"] h2 button')?.getAttribute("aria-label"),
      "Dozily, 2 routines",
      "the trigger's name joins the label and the count with separators",
    )

    // Every heading starts open: each bot's cards stand under it.
    assert.ok(findText("h3", "Morning watch"), "the first bot's card, drawn")
    assert.ok(findText("h3", "Night audit"), "the second bot's card, drawn")

    // The reader folds one bot's section: its cards go, its heading and every other bot's cards stay.
    await click(find('section[aria-label="Mainly"] h2 button'))
    await until(async () => !findText("h3", "Morning watch"), "the folded bot's card gone")
    assert.ok(findText("h3", "Night audit"), "the bot next to it is untouched")
    assert.ok(
      wordsOf(find('section[aria-label="Mainly"] h2')).startsWith("Mainly"),
      "the heading stays, naming its bot",
    )
    assert.equal(headingCount("Mainly"), "1", "and keeps its count")

    // The fold is written to this device's own record, keyed by the bot, and nowhere else.
    assert.deepEqual(
      JSON.parse(localStorage.getItem("gots:routine-folds") ?? "{}"),
      { [BOT_A.id]: true },
      "the record names the bot whose heading was closed",
    )
    assert.deepEqual(
      appearanceOf(await db.settings.get("settings")),
      appearanceBefore,
      "and the account's appearance record is exactly as it was",
    )
  })

  // A later visit reads the same record: the fold the reader left is where they left it.
  await mount(oneScreen(), async () => {
    await until(
      async () => sectionLabels().length === 4,
      "a section for every bot on the later visit",
    )
    await until(async () => jobNames().length === 7, "every other bot's cards")
    absentText("h3", "Morning watch")
    assert.ok(findText("h3", "Night audit"), "while the other bots still draw theirs")

    // Under Healthy the paused bot's count follows the pill, and its mark still names its whole set.
    await click(pill("Healthy"))
    await until(async () => !text().includes("Otherly"), "the failing bot, emptied by the pill")
    assert.deepEqual(
      sectionLabels(),
      ["Dozily", "Mainly", "Stately"],
      "the bots the pill keeps a job of",
    )
    assert.equal(headingCount("Dozily"), "1", "the count follows the Healthy pill")
    // The closed heading opens again: the press is the reader's own, both ways, and the record drops
    // the bot it opened.
    await click(find('section[aria-label="Mainly"] h2 button'))
    await until(async () => Boolean(findText("h3", "Morning watch")), "the reopened bot's card")
    assert.deepEqual(
      JSON.parse(localStorage.getItem("gots:routine-folds") ?? "{}"),
      {},
      "an open bot keeps no entry in the record",
    )
  })
  localStorage.clear()
})

/**
 * A bot's address lands the one screen with that bot's heading open, over the fold the reader left and
 * without writing it: the stored record still closes the heading on the plain address, the reader's own
 * press is what is written, and a later visit keeps the fold they left (G10).
 */
test("an address under a bot lands the one screen with that bot's heading open, and a later visit keeps the fold the reader left", async () => {
  localStorage.clear()
  await seed({ bots: [BOT_A] })
  // The fold this reader left on this device: the bot's heading is closed.
  setFold(BOT_A.id, true)
  const record = () => JSON.parse(localStorage.getItem("gots:routine-folds") ?? "{}")
  assert.deepEqual(record(), { [BOT_A.id]: true }, "the stored fold starts closed")

  await mount(oneScreen(`/b/${BOT_A.id}/routines`), async () => {
    await until(async () => path() === "/routines", "the one screen in the address's place")
    await until(async () => Boolean(findText("h3", "Morning watch")), "the bot's cards")
    assert.deepEqual(sectionLabels(), ["Mainly"], "the screen draws the bot the address named")
    assert.ok(
      find('section[aria-label="Mainly"] h2 button'),
      "with its heading, drawn open over the fold the record keeps",
    )
    assert.deepEqual(
      record(),
      { [BOT_A.id]: true },
      "and the stored fold is still closed: opening it for the visit wrote nothing",
    )

    // The reader's press is their own answer: it closes the heading they were shown open, and the
    // record holds the answer they gave.
    await click(find('section[aria-label="Mainly"] h2 button'))
    await until(async () => !findText("h3", "Morning watch"), "the heading the reader closed")
    assert.deepEqual(record(), { [BOT_A.id]: true }, "stored as the reader's own answer")
  })

  // A later visit by the plain address keeps the fold the reader left.
  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 1, "the bot's section")
    assert.ok(find('section[aria-label="Mainly"] h2'), "its heading still stands")
    absentText("h3", "Morning watch")

    // And a press there opens it, written like any other.
    await click(find('section[aria-label="Mainly"] h2 button'))
    await until(async () => Boolean(findText("h3", "Morning watch")), "the heading opened again")
    assert.deepEqual(record(), {}, "an opened heading keeps no entry in the record")
  })

  setFold(BOT_A.id, false)
  localStorage.clear()
})

/**
 * A visit's open is spent on the first draw: the entry's state is cleared, so a reload or Back on it
 * reads the stored fold again, while the visit itself still shows the heading open.
 */
test("a visit's open is spent on the first draw, so a reload or Back finds the stored fold again", async () => {
  setFold(BOT_A.id, false)
  localStorage.clear()
  await seed({ bots: [BOT_A] })
  // The fold this reader left: closed. The entry still carries a leftover open for this visit.
  setFold(BOT_A.id, true)
  const record = () => JSON.parse(localStorage.getItem("gots:routine-folds") ?? "{}")
  assert.deepEqual(record(), { [BOT_A.id]: true }, "the stored fold starts closed")

  await mount(
    <MemoryRouter initialEntries={[{ pathname: "/routines", state: { open: BOT_A.id } }]}>
      <VisitState />
      <Routes>
        <Route path="routines" element={<RoutinesScreen />} />
      </Routes>
    </MemoryRouter>,
    async () => {
      await until(async () => Boolean(findText("h3", "Morning watch")), "the visit's open heading")
      await until(
        () => find("[data-visit-state]")?.getAttribute("data-visit-state") === "null",
        "the visit's state to be spent",
      )
      assert.deepEqual(record(), { [BOT_A.id]: true }, "and the stored fold still closed")
    },
  )

  // The same entry loaded again — a reload, or Back onto it — carries no open, so the fold stands.
  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 1, "the bot's section")
    absentText("h3", "Morning watch")
  })

  setFold(BOT_A.id, false)
  localStorage.clear()
})

test("a pill that keeps no job anywhere says its sentence once above the sections that stand", async () => {
  // A bot that answered with no jobs and a bot whose host refused cron: neither is a filter result,
  // so the pill that keeps none of the healthy bot's jobs still draws both — and, since no bot holds
  // a job the pill keeps, the screen says the pill's sentence once, above them.
  await seed({ bots: [BOT_A, BOT_E, BOT_F] })
  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 3, "a section for every bot")
    await click(pill("Paused"))
    assert.deepEqual(
      sectionLabels(),
      ["Cronless", "Emptily"],
      "the refused bot and the empty bot stand, though the pill keeps no job of either",
    )
    assert.ok(text().includes("Cron isn't available on this Hermes server."), "in their own words")
    assert.equal(
      (text().match(/No paused routines\./g) ?? []).length,
      1,
      "and the screen says the pill's sentence once, since no bot holds one",
    )
    assert.ok(
      text().indexOf("No paused routines.") < text().indexOf("Cronless"),
      "above the sections that say why their bot has none",
    )
  })
})

test("an empty bot beside a healthy one under Failing keeps its section, and the sentence is said once", async () => {
  // The healthy bot holds no failing job, so it is not drawn; the empty bot's section is evidence
  // rather than a filter result, so it stands — and nothing anywhere matches the pill.
  await seed({ bots: [BOT_A, BOT_F] })
  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 1, "the healthy bot's job")
    await click(pill("Failing"))
    assert.deepEqual(
      sectionLabels(),
      ["Emptily"],
      "the empty bot's section stands, though the pill keeps no job of it",
    )
    assert.equal(
      (text().match(/No failing routines\./g) ?? []).length,
      1,
      "the screen says the pill's sentence once",
    )
    assert.ok(
      text().indexOf("No failing routines.") < text().indexOf("Emptily"),
      "above the section that stands",
    )
    absentText("h3", "Morning watch")
  })
})

/**
 * Each bot's section carries its own read state, and the pill narrows jobs, never evidence: a host
 * that refuses cron, a host with no plugin, a host with nothing scheduled and a healthy host stand
 * side by side, each saying its own sentence under its own heading while the healthy one draws its
 * cards. Under Failing the emptied healthy bot goes, the three evidence sections stay, and the pill's
 * sentence is said once above them. A refresh that fails over a bot whose jobs already landed keeps
 * those cards and says a quiet line above them.
 */
test("a refused bot, a plugin-less bot and an empty bot each say so in their own section, a healthy bot beside them still draws its cards, and the refusal is still drawn under Failing", async () => {
  await seed({ bots: [BOT_A, BOT_E, BOT_F, BOT_H] })
  // What the screen's reads asked each host for: the refresh below waits on the healthy host's own
  // ask before it reads the quiet line the failed refresh draws over that bot's cards.
  const asked = new Map<string, number>()
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/api/jobs")) asked.set(url.host, (asked.get(url.host) ?? 0) + 1)
    return served(input, init)
  }) as typeof fetch
  const healthyHost = new URL(BOT_A.baseUrl).host

  const says = (label: string, words: string) =>
    (find(`section[aria-label="${label}"]`)?.textContent ?? "").includes(words)

  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 4, "a section for every bot")
    assert.deepEqual(
      sectionLabels(),
      ["Cronless", "Emptily", "Mainly", "Pluglessly"],
      "one section per bot, in bot-name order, whatever state it is in",
    )
    for (const label of sectionLabels()) {
      assert.ok(
        wordsOf(find(`section[aria-label="${label}"] h2`)).startsWith(label),
        `${label}'s heading names its bot, drawn for every state`,
      )
    }

    // Each answer draws in the section it was read for, and nowhere else.
    await until(
      async () => says("Cronless", "Cron isn't available on this Hermes server."),
      "the refused bot's sentence",
    )
    await until(
      async () => says("Pluglessly", "Routines need the Gots plugin on this Hermes server."),
      "the plugin-less bot's install copy",
    )
    await until(async () => says("Emptily", "No routines yet."), "the empty bot's sentence")
    await until(async () => says("Mainly", "Morning watch"), "the healthy bot's card")

    // The count is a claim about what the bot's host said: a bot that never answered with jobs
    // makes none — no "0 routines" over a refusal or a missing plugin — while a host that answered
    // with none really did say zero.
    assert.equal(wearsCount("Cronless"), false, "a refused bot's heading draws no count pill")
    assert.equal(wearsCount("Pluglessly"), false, "and neither does a plugin-less bot's")
    assert.equal(headingCount("Mainly"), "1", "the bot that answered counts its routine")
    assert.equal(
      headingCount("Emptily"),
      "0",
      "and one that answered with none counts zero",
    )

    assert.ok(
      says("Cronless", "Refresh reads this bot again."),
      "the refusal says what the screen's one Refresh does for it",
    )
    assert.ok(
      !says("Cronless", "No routines yet.") && !says("Pluglessly", "No routines yet."),
      "no other bot's answer is drawn under the refusal or the missing plugin",
    )
    assert.ok(
      !says("Mainly", "Cron isn't available on this Hermes server."),
      "and no bot's failure reaches the healthy one beside it",
    )
    assert.ok(
      findAll('section[aria-label="Emptily"] button').some((one) => wordsOf(one) === "New routine"),
      "the empty bot offers the one action that fills it, in its own section",
    )
    assert.deepEqual(jobNames(), ["Morning watch"], "only the healthy bot draws a card")

    // The pill narrows jobs, never evidence: the healthy bot has jobs the pill keeps none of and is
    // not drawn; the refused, plugin-less and empty sections stand with their own words.
    await click(pill("Failing"))
    assert.deepEqual(
      sectionLabels(),
      ["Cronless", "Emptily", "Pluglessly"],
      "the emptied healthy bot goes and the evidence sections stay",
    )
    assert.ok(
      says("Cronless", "Cron isn't available on this Hermes server."),
      "the refusal survives the pill",
    )
    assert.ok(
      says("Pluglessly", "Routines need the Gots plugin on this Hermes server."),
      "and so does the missing plugin",
    )
    assert.ok(says("Emptily", "No routines yet."), "and the bot with no jobs at all says so")
    assert.ok(
      !text().includes("Morning watch"),
      "the healthy bot's job, emptied by the pill, is gone",
    )
    assert.equal(
      (text().match(/No failing routines\./g) ?? []).length,
      1,
      "and the screen says the pill's sentence once, over the sections that stand",
    )
    assert.ok(
      text().indexOf("No failing routines.") < text().indexOf("Cronless"),
      "above them rather than in a section's place",
    )

    await click(pill("All"))
    assert.deepEqual(
      sectionLabels(),
      ["Cronless", "Emptily", "Mainly", "Pluglessly"],
      "All brings the healthy bot back beside the rest",
    )
    assert.equal(
      (text().match(/No routines yet\./g) ?? []).length,
      1,
      "only the bot that answered with none says it, in its own section",
    )

    // A refresh over jobs already landed that the host then refuses: the cards stay, and the read's
    // failure is said in one quiet line above them rather than in the host's words.
    const before = asked.get(healthyHost) ?? 0
    HOSTS["routine-a.test"].refuses = 500
    try {
      await chooseAction("Refresh")
      await until(
        async () => (asked.get(healthyHost) ?? 0) > before,
        "the healthy bot's host asked again",
      )
      await until(
        async () => says("Mainly", "Couldn't read this bot just now. Showing what it last said."),
        "the failed refresh's quiet line",
      )
      assert.ok(says("Mainly", "Morning watch"), "a failed read over landed jobs keeps their cards")
      assert.ok(
        !says("Mainly", "Cron scheduler is not available."),
        "and says no refusal where they stand",
      )
      assert.equal(headingCount("Mainly"), "1", "the heading still counts what it holds")
    } finally {
      delete HOSTS["routine-a.test"].refuses
    }
  })
})

test("a refresh that fails over jobs already landed keeps the cards and says the read failed", async () => {
  await seed({ bots: [BOT_A] })
  // The host answers the first read, then refuses the one Refresh asks for.
  let refuses = false
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (refuses && url.pathname.endsWith("/api/jobs"))
      return json({ error: { message: "Cron scheduler is not available." } }, 500)
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Morning watch")), "the landed card")
    refuses = true
    await chooseAction("Refresh")
    await until(
      async () => text().includes("Couldn't read this bot just now. Showing what it last said."),
      "the failed refresh's quiet line",
    )
    assert.ok(findText("h3", "Morning watch"), "the card the last answer landed still stands")
    assert.equal(
      (text().match(/Couldn't read this bot just now\./g) ?? []).length,
      1,
      "said once, above the card",
    )
    assert.ok(
      text().indexOf("Couldn't read this bot just now.") < text().indexOf("Morning watch"),
      "above it rather than in its place",
    )
    assert.ok(
      !text().includes("Cron scheduler is not available."),
      "and the host's refusal is not drawn over evidence it did not answer",
    )
  })
})

test("a delete the host refuses stays in the dialog", async () => {
  const writes = await seed({ deleteRefuses: "The routine is running right now." })
  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Morning watch")), "the routine's card")
    await click(find('[aria-label="Morning watch options"]'))
    const remove = () =>
      findAll('[role="menuitem"]').find((one) => wordsOf(one) === "Delete") ?? null
    await until(async () => Boolean(remove()), "the card's Delete")
    await click(remove())
    await until(async () => text().includes("Delete this routine?"), "the confirmation")
    const confirm = findAll("button").find((one) => wordsOf(one) === "Delete routine") ?? null
    await click(confirm)

    await until(async () => writes.length > 0, "the delete's request")
    await until(
      async () => text().includes("The routine is running right now."),
      "the host's own sentence, in the dialog",
    )
    assert.ok(findText("h3", "Morning watch"), "the card stays, because the routine did")
  })
})

test("a ledger the host refuses keeps the jobs and says only the history is missing", async () => {
  await seed({ bots: [BOT_A] })
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/plugins/gots/cron/runs"))
      return json({ error: { message: "The ledger is down." } }, 500)
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    await until(
      async () => text().includes("Run history isn't available from this host."),
      "the failed ledger's quiet line",
    )
    assert.ok(findText("h3", "Morning watch"), "the jobs the host answered still draw their cards")
    assert.equal(headingCount("Mainly"), "1", "and the heading still counts them")
    assert.ok(
      !text().includes("Routines need the Gots plugin on this Hermes server."),
      "a ledger that failed is not a missing plugin",
    )
    assert.ok(
      !text().includes("Couldn't read this bot just now."),
      "and the jobs half is not drawn as a refusal",
    )
  })
})

test("a bot whose refresh failed keeps its section under a pill that matches none of its jobs", async () => {
  await seed({ bots: [BOT_A] })
  // The host answers the first read, then refuses the one Refresh asks for.
  let refuses = false
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (refuses && url.pathname.endsWith("/api/jobs"))
      return json({ error: { message: "Cron scheduler is not available." } }, 500)
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Morning watch")), "the landed card")
    refuses = true
    await chooseAction("Refresh")
    await until(
      async () => text().includes("Couldn't read this bot just now."),
      "the failed refresh",
    )

    // The pill keeps none of this bot's jobs; the refusal is evidence, not a filter result.
    await click(pill("Failing"))
    assert.deepEqual(
      sectionLabels(),
      ["Mainly"],
      "the refused bot's section stands under a pill that matches none of its jobs",
    )
    assert.ok(
      (find('section[aria-label="Mainly"]')?.textContent ?? "").includes(
        "Cron scheduler is not available.",
      ),
      "and its refusal is drawn in it",
    )
  })
})

test("the empty sentence waits until every section's read has settled", async () => {
  await seed({ bots: [BOT_A, BOT_F] })
  // Hold the healthy bot's jobs read: the empty bot answers while this one is still out.
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const served = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.host === new URL(BOT_A.baseUrl).host && url.pathname.endsWith("/api/jobs")) await gate
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().includes("Emptily"), "the answered empty bot")
    await click(pill("Failing"))
    await settle()
    assert.ok(
      !text().includes("No failing routines."),
      "no sentence is drawn while a section's read is still out",
    )

    release()
    await until(async () => text().includes("No failing routines."), "the sentence once it settles")
    assert.equal(
      (text().match(/No failing routines\./g) ?? []).length,
      1,
      "said once, when every read has settled and nothing matches",
    )
  })
})

test("under All an answered empty bot says it once, in its own section", async () => {
  await seed({ bots: [BOT_F] })
  await mount(oneScreen(), async () => {
    await until(async () => sectionLabels().length === 1, "the bot's section")
    await until(
      async () => Boolean(findText("p", "No routines yet.")),
      "the section's own sentence",
    )
    await settle()
    assert.equal(
      (text().match(/No routines yet\./g) ?? []).length,
      1,
      "the section's sentence, not the screen's on top of it",
    )
    assert.ok(
      (find('section[aria-label="Emptily"]')?.textContent ?? "").includes("No routines yet."),
      "and it is the section's",
    )
    assert.ok(missing('p[role="status"]'), "the screen adds no sentence of its own")
  })
})

test("a bot re-linked to another server re-reads there and draws that host's jobs", async () => {
  await seed({ bots: [BOT_A] })
  const asked: string[] = []
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/api/jobs")) asked.push(url.host)
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Morning watch")), "the first host's job")
    assert.deepEqual(asked, ["routine-a.test"], "the bot was read at the host it was linked to")

    // The reader links the bot to another server: its connection is part of its read's key.
    await act(async () => {
      await db.profiles.update(BOT_A.id, {
        baseUrl: "http://routine-z.test/v1",
        updatedAt: 2,
      })
    })

    await until(async () => Boolean(findText("h3", "Sunset watch")), "the new host's job")
    assert.ok(asked.includes("routine-z.test"), "the screen asked the new host")
    assert.ok(!findText("h3", "Morning watch"), "and the old host's job is gone")
  })
})

test("an answer still out for a connection the bot has left never reaches the screen", async () => {
  await seed({ bots: [BOT_A] })
  // The first host's jobs read is held, so the reader re-links the bot before it answers.
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const served = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.host === new URL(BOT_A.baseUrl).host && url.pathname.endsWith("/api/jobs")) await gate
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    // The bot is linked to another server while the old host's read is still out: the answers are
    // held by bot and connection, so the new host is asked and read at once.
    await act(async () => {
      await db.profiles.update(BOT_A.id, {
        baseUrl: "http://routine-z.test/v1",
        updatedAt: 2,
      })
    })
    await until(async () => Boolean(findText("h3", "Sunset watch")), "the new host's job")

    // The old read answers now, with the job the host it came from holds: it lands under the
    // connection it was read at, so the screen — asking at the new one — never draws it.
    release()
    await settle()
    assert.ok(findText("h3", "Sunset watch"), "the new connection's job stands")
    assert.ok(
      !findText("h3", "Morning watch"),
      "and the old host's answer, landing late, draws nothing on the new connection",
    )
  })
})

test("coming back to the screen reads every bot again", async () => {
  await seed({ bots: [BOT_A, BOT_B] })
  const reads = new Map<string, number>()
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/api/jobs")) reads.set(url.host, (reads.get(url.host) ?? 0) + 1)
    return served(input, init)
  }) as typeof fetch
  const asked = (bot: typeof BOT_A) => reads.get(new URL(bot.baseUrl).host) ?? 0

  await mount(oneScreen(), async () => {
    await until(async () => jobNames().length === 2, "both bots' routines")
    const before = new Map(reads)

    await act(async () => {
      void document.dispatchEvent(new Event("visibilitychange"))
    })

    await until(
      async () =>
        [BOT_A, BOT_B].every((bot) => asked(bot) > (before.get(new URL(bot.baseUrl).host) ?? 0)),
      "every bot read again on the return",
    )
  })
})

test("a cron change the host streams reads the bot again, and no timer stands in for it", async () => {
  await seed({ bots: [BOT_A] })
  const reads: string[] = []
  const served = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    if (url.pathname.endsWith("/api/jobs")) reads.push(url.host)
    return served(input, init)
  }) as typeof fetch

  await mount(oneScreen(), async () => {
    await until(async () => Boolean(findText("h3", "Morning watch")), "the bot's routine")
    const before = reads.length

    // The plugin streams a cron change when a job of the bot's moves — a manual run starting, a run
    // ending — and the section answers the news by reading its bot again.
    await act(async () => noteChange(connectionKey(BOT_A), "cron"))
    await until(async () => reads.length > before, "the bot read again on the news")
  })

  // A manual run's result is the host's to report, not a moment guessed at afterwards: the section
  // subscribes to the change feed and carries no timer of its own.
  const source = readFileSync(
    new URL("../src/components/routine-section.tsx", import.meta.url),
    "utf8",
  )
  assert.ok(
    source.includes('useChanges("cron", profile)'),
    "the section hears the host's own cron changes",
  )
  assert.ok(!source.includes("setTimeout"), "and no timer stands in for the host's news")
  assert.ok(!source.includes("5_000"), "no run is waited out on a guessed delay")
})
