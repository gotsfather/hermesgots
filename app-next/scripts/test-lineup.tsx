/**
 * Lineup with real bots: the layout and where it sends you, every bot's work on one page, the send
 * button that is a bot, and a host that is away taking nothing else down with it.
 */
import assert from "node:assert/strict"
import test, { afterEach, beforeEach } from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router"

import { together, type Gathered, type Part } from "@/components/lineup-gather"
import type { Bot } from "@/components/bots"
import { db, type Conversation, type Profile } from "@/lib/db"
import { fanOrder, setLayout } from "@/lib/layout-choice"
import { BotHubScreen, OpenLastBot } from "@/screens/bot-hub"
import { LineupScreen } from "@/screens/lineup-hub"
import { click, find, mount, settle, until } from "./component-kit"

const T = Date.now()
const profile = (id: string, name: string, host: string, at: number): Profile => ({
  id,
  name,
  baseUrl: `https://${host}.invalid/p/${id}/v1`,
  apiKey: "k",
  model: "",
  botId: id,
  hermesProfile: id,
  createdAt: at,
  updatedAt: at,
})
const ADA = profile("ada", "Ada", "home", 1)
const BEN = profile("ben", "Ben", "laptop", 2)
const chat = (id: string, bot: string, title: string, more: object = {}) =>
  ({
    id,
    profileId: bot,
    title,
    hermesSessionId: `s-${id}`,
    createdAt: T - 9e5,
    updatedAt: T - 6e4,
    ...more,
  }) as Conversation

/** What each bot's plugin answers; a host in `away` answers nothing. */
let away: string[] = []
let asked: string[] = []
const FEATURES = ["research", "research_compare", "cron_runs", "shelf", "shelf_ask", "canvas"]
const mission = (id: string, title: string, stage: string) => ({
  id,
  type: "learn",
  input: title,
  title,
  goal: title,
  format: "guide",
  audience: "Me",
  depth: "overview",
  outline: ["One"],
  source_kinds: ["web"],
  stage,
  created_at: T - 6e4,
  updated_at: T - 6e4,
  formats: ["guide"],
})
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
const job = (id: string, name: string, next: number) => ({
  id,
  name,
  prompt: name,
  schedule: { kind: "cron", expr: "0 8 * * *", display: "0 8 * * *" },
  enabled: true,
  state: "scheduled",
  next_run_at: new Date(next).toISOString(),
  deliver: "local",
})
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const method = init?.method ?? (input instanceof Request ? input.method : "GET")
  const bot = /\/p\/([^/]+)/.exec(url.pathname)?.[1] ?? ""
  asked.push(`${method} ${bot} ${url.pathname.split("/").at(-1)}`)
  if (away.some((host) => url.hostname.startsWith(host))) throw new TypeError("Failed to fetch")
  if (url.pathname.endsWith("/health")) return json({ status: "ok" })
  if (url.pathname.endsWith("/info"))
    return json({ version: "0.163.0", features: FEATURES, research: { ready: true, reason: "" } })
  if (url.pathname.endsWith("/runs/live")) return json({ sessions: {} })
  if (url.pathname.endsWith("/api/jobs"))
    return json({
      jobs:
        bot === "ada"
          ? [job("j1", "Morning brief", T + 9e6)]
          : [job("j2", "Flight prices", T + 6e5)],
    })
  if (url.pathname.endsWith("/cron/runs")) return json({ runs: {} })
  if (url.pathname.endsWith("/research"))
    return method === "POST"
      ? json({ mission: mission("made", "Asked here", "brief") })
      : json({
          missions: [
            bot === "ada"
              ? mission("r1", "How passkeys work", "reading")
              : mission("r2", "Porto in March", "brief"),
          ],
        })
  return json({ error: { message: "none" } }, 404)
}) as typeof fetch

let back = () => {}
function Address() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  back = () => void navigate(-1)
  return <output data-address={pathname} />
}
const app = (at: string) => (
  <MemoryRouter initialEntries={[at]}>
    <Address />
    <Routes>
      <Route path="/" element={<OpenLastBot />} />
      <Route path="/all/*" element={<LineupScreen />} />
      <Route path="/bot/:botId/*" element={<BotHubScreen />} />
    </Routes>
  </MemoryRouter>
)
const address = () => find("[data-address]")?.getAttribute("data-address")
const at = (path: string) => until(() => address() === path, `the address is ${path}`)
const page = () => document.body.textContent ?? ""
const says = (words: string) => until(() => page().includes(words), `the page says ${words}`)
const button = (name: string | RegExp) =>
  [...document.querySelectorAll<HTMLElement>("button")].find((b) => {
    const label = b.getAttribute("aria-label") ?? b.textContent ?? ""
    return typeof name === "string" ? label === name : name.test(label)
  }) ?? null
const type = async (value: string) => {
  const field = document.querySelector("textarea")
  assert.ok(field, "there is a box")
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
/** Lets go of the fan on a bot's face, as its keyboard does. */
const pick = async (name: string) => {
  await until(() => Boolean(seat(name)), `${name} is in the fan`)
  await click(seat(name))
}
const seat = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemradio]")].find((b) =>
    (b.getAttribute("aria-label") ?? "").startsWith(name),
  ) ?? null

beforeEach(async () => {
  away = []
  asked = []
  await db.profiles.bulkPut([ADA, BEN])
  await db.conversations.bulkPut([
    chat("m1", "ada", "New chat", { main: true }),
    chat("t1", "ada", "Clean the disk"),
    chat("t2", "ben", "Weekend in Porto"),
  ])
  setLayout("lineup")
})
afterEach(async () => {
  setLayout("spotlight")
  await db.profiles.clear()
  await db.conversations.clear()
})

test("a device that never chose opens on Lineup", async () => {
  localStorage.removeItem("gots-next:layout")
  await mount(app("/"), async () => {
    await at("/all/chat")
  })
})

test("the app's name heads the menu and leads back to the bots", async () => {
  await mount(app("/all/threads"), async () => {
    await says("Clean the disk")
    await click(button(/^Open the menu/))
    await until(() => Boolean(button("Gots, go to Bots")), "the menu is headed by the name")
    await click(button("Gots, go to Bots"))
    await at("/all/chat")
  })
})

test("Lineup opens on the bots, and Spotlight on the last bot", async () => {
  await mount(app("/"), async () => {
    await at("/all/chat")
    await says("Ben")
    assert.ok(button("New bot"))
    await act(async () => setLayout("spotlight"))
    await settle()
    await until(() => Boolean(address()?.startsWith("/bot/")), "one bot's screen shows")
  })
})

test("with one bot there is nothing to line up", async () => {
  await db.profiles.delete("ben")
  await mount(app("/all/threads"), async () => {
    await at("/bot/ada/threads")
  })
})

test("every bot's threads are one list, and Back from one returns to it", async () => {
  await mount(app("/all/threads"), async () => {
    await says("Clean the disk")
    await says("Weekend in Porto")
    await click(button(/Weekend in Porto/))
    await at("/bot/ben/threads/t2")
    await act(async () => back())
    await at("/all/threads")
  })
})

test("a bot's own list pages send you to Lineup's", async () => {
  await mount(app("/bot/ada/threads"), async () => {
    await at("/all/threads")
  })
})

test("words go to the bot let go on, whose start then has them", async () => {
  await mount(app("/all/research"), async () => {
    await says("How passkeys work")
    await until(() => Boolean(button("Send to…")), "the button asks who")
    await type("Is the water hard here?")
    await click(button("Send to…"))
    await pick("Ben")
    await until(() => asked.includes("POST ben research"), "Ben's host was asked")
    assert.ok(!asked.includes("POST ada research"), "and no one else's")
  })
})

test("a host that is away holds up no one else's missions", async () => {
  away = ["laptop"]
  await mount(app("/all/research"), async () => {
    await says("How passkeys work")
    await says("laptop.invalid is offline")
  })
})

test("with every host away a place never says it is empty", async () => {
  away = ["laptop", "home"]
  await mount(app("/all/shelf"), async () => {
    await says("All bots are offline")
    assert.ok(!page().includes("Nothing"), page())
  })
})

test("what runs next leads, whichever bot runs it, and the rest follow by time", async () => {
  await mount(app("/all/routines"), async () => {
    await says("Morning brief")
    await until(() => Boolean(find('[aria-label="Next up: Flight prices"]')), "Ben's runs first")
    assert.equal(find('[aria-label="Next up: Morning brief"]'), null)
  })
})

test("a thing two bots on one host list shows once, and the same id on another host is its own", () => {
  const part = (key: string, when: number): Part => ({ key, at: when, node: key })
  const board = (id: string, host: string, parts: Part[]): Gathered<Part[]> => ({
    bot: { id, host } as Bot,
    board: parts,
  })
  const boards = [
    board("ada", "home", [part("x", 1), part("y", 3)]),
    board("cy", "home", [part("x", 1)]),
    board("ben", "laptop", [part("x", 2)]),
  ]
  assert.deepEqual(
    together(boards, (b) => b).map((p) => p.key),
    ["home/y", "laptop/x", "home/x"],
  )
  assert.deepEqual(
    together(boards, (b) => b, "soonest").map((p) => p.key),
    ["home/x", "laptop/x", "home/y"],
  )
})

test("the fan leads with the last picked, then the last opened", () => {
  const bots = ["a", "b", "c", "d"].map((id) => ({ id }) as Bot)
  assert.deepEqual(
    fanOrder(bots, ["c"], ["d", "c"]).map((b) => b.id),
    ["c", "d", "a", "b"],
  )
})
