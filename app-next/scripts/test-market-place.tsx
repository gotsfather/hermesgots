/**
 * The Marketplace with a real bot, over a faked host: an add from its first press to its tick, what
 * an add stops on (a value, a scan's warning, a sign-in), removing, a server of the reader's own, and
 * the address a sign-in comes back to.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { BOTS } from "@/components/bots"
import { db, type Profile } from "@/lib/db"
import { MARKET_JOB_MS } from "@/lib/freshness"
import { marketAt } from "@/lib/market-features"
import { marketItem } from "@/lib/market-host"
import { deliverSignIn, handedOver, handoffFor, returnOf, startSignIn } from "@/lib/mcp-access"
import { BotHubScreen } from "@/screens/bot-hub"
import { MarketPlace } from "@/screens/market-place"

import { click, mount, settle, until } from "./component-kit"

type Raw = Record<string, unknown>
const SKILL = {
  id: "skill:o/creative/pixel",
  kind: "skill",
  name: "Pixel art",
  does: "Draws",
  by: "Hermes",
}
const SERVER = {
  id: "mcp:com.notion/mcp",
  kind: "mcp",
  name: "Notion",
  does: "Notes",
  by: "notion.com",
}
const KEYED = {
  ...SERVER,
  id: "mcp:com.github/mcp",
  name: "GitHub",
  needs: [{ name: "GITHUB_TOKEN", label: "GitHub token", secret: true, optional: false }],
}
const LISTED = [SKILL, SERVER, KEYED]

const profile = (base: string): Profile => ({
  id: "p1",
  name: "Hermes",
  baseUrl: `https://${base}.invalid/v1`,
  apiKey: "own",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
})

/** A host with the marketplace's routes. `ends` says how each listing's add settles. */
function host(ends: Record<string, Raw>, features = ["market", "market_skills", "market_mcp"]) {
  const added: Raw[] = []
  let jobs: Raw[] = []
  const writes: { route: string; body: Raw }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const route = url.pathname.split("/plugins/gots")[1] ?? url.pathname
    const json = (body: unknown, status = 200) => Response.json(body as object, { status })
    if (route === "/info") return json({ version: "0.166.0", features })
    const body = init?.body ? (JSON.parse(String(init.body)) as Raw) : undefined
    if (body) writes.push({ route, body })
    const has = () => json({ items: added, missing: [], jobs })
    if (route === "/market")
      return json({ covers: [], shelves: [{ id: "all", title: "Start here", items: LISTED }] })
    if (route === "/market/item")
      return json(LISTED.find((one) => one.id === url.searchParams.get("id")))
    if (route === "/market/added") return has()
    if (route === "/market/add" && body) {
      jobs = [{ id: body.id, state: "adding" }]
      return json(jobs[0])
    }
    if (route === "/market/jobs") {
      jobs = jobs.map((job) => {
        const id = String(job.id)
        const last = writes.filter((one) => one.route === "/market/add").at(-1)?.body
        const end = last?.anyway ? { state: "added" } : (ends[id] ?? { state: "added" })
        if (end.state === "added" || end.state === "signin")
          added.push({ ...LISTED.find((one) => one.id === id), local: "it", on: true })
        return { id, ...end }
      })
      return json({ jobs })
    }
    if (route === "/market/remove") {
      added.length = 0
      jobs = []
      return has()
    }
    if (route === "/mcp/custom") return json({})
    if (route === "/mcp/notion/access")
      return json({ object: { access: { url: "https://notion.example/authorize?state=s1" } } })
    if (route === "/mcp/notion/access/callback") return json({})
    return json({ error: { message: "No such route" } }, 404)
  }) as typeof fetch
  return {
    writes,
    of: (route: string) => writes.filter((one) => one.route === route).map((one) => one.body),
  }
}

/** The place reads its host off the profile of its bot's id. */
const BOT = { ...BOTS[0], id: "p1", name: "Hermes", host: "Hermes’s host" }

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === name || b.getAttribute("aria-label") === name,
  ) ?? null
const says = (words: string) => (document.body.textContent ?? "").includes(words)
const type = async (field: Element | null, value: string) => {
  assert.ok(field, "the field is on screen")
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}

let round = 0
/** The place at an address, over a bot of its own, since what a host answered is held by its name. */
async function place(address: string, body: (base: string) => Promise<void>) {
  const base = `market${++round}`
  await db.profiles.clear()
  await db.profiles.put(profile(base))
  const [under, search = ""] = address.split("?")
  // The hub's own two layers, which the search box and the sheets are drawn in.
  const slots = { dock: document.createElement("div"), over: document.createElement("div") }
  document.body.append(slots.dock, slots.over)
  try {
    await mount(
      <MarketPlace
        bot={BOT}
        at={marketAt(under || undefined, search)!}
        onVisit={() => undefined}
        onTab={() => undefined}
        onBack={() => undefined}
        slots={slots}
      />,
      async () => {
        await until(
          () => says("Pixel art") || says("Notion") || says("can’t add"),
          "the place is read",
        )
        await body(base)
      },
    )
  } finally {
    slots.dock.remove()
    slots.over.remove()
    await db.profiles.clear()
  }
}

/** An add's end is read on the job beat, which is longer than `until` waits for. */
async function ended(ok: () => boolean, words: string) {
  await act(async () => new Promise((resolve) => setTimeout(resolve, MARKET_JOB_MS)))
  await until(ok, words)
}

test("a listing is added on the host, and its row ends on a tick", async () => {
  const at = host({})
  await place("", async () => {
    await click(button("Add Pixel art"))
    assert.deepEqual(at.of("/market/add"), [{ id: SKILL.id, values: {}, anyway: false }])
    await ended(() => !button("Add Pixel art") && !button("Adding Pixel art"), "the add lands")
    assert.ok(says("1 added"))
    assert.ok(button("Add Notion"), "nothing else was added")
  })
})

test("a value a listing needs is asked for before anything is sent", async () => {
  const at = host({})
  await place("", async () => {
    await click(button("Add GitHub"))
    await until(() => says("GitHub token"), "the sheet asks")
    assert.deepEqual(at.of("/market/add"), [])
    assert.ok((button("Add") as HTMLButtonElement).disabled, "an empty needed value can't be added")
    const field = document.querySelector('[role="dialog"] input')
    assert.equal(field?.getAttribute("type"), "password")
    await type(field, "ghp_x")
    await click(button("Add"))
    assert.deepEqual(at.of("/market/add"), [
      { id: KEYED.id, values: { GITHUB_TOKEN: "ghp_x" }, anyway: false },
    ])
  })
})

test("a scan's warning is read before it can be passed, and a refusal can't be", async () => {
  const findings = [{ what: "Pipes a download", where: "setup.sh" }]
  const at = host({ [SKILL.id]: { state: "scan", findings } })
  await place("", async () => {
    await click(button("Add Pixel art"))
    await ended(() => says("Pipes a download"), "the scan's sheet")
    await click(button("Add anyway"))
    assert.deepEqual(
      at.of("/market/add").map((one) => one.anyway),
      [false, true],
    )
  })
  host({ [SKILL.id]: { state: "refused", findings } })
  await place("", async () => {
    await click(button("Add Pixel art"))
    await ended(() => says("Hermes won’t add Pixel art"), "the refusal")
    assert.equal(button("Add anyway"), null)
  })
})

test("a server that signs you in opens its sign-in once it is added", async () => {
  host({ [SERVER.id]: { state: "signin", server: "notion" } })
  await place("", async () => {
    await click(button("Add Notion"))
    await ended(() => says("Sign in to Notion"), "the sign-in sheet")
  })
})

test("what the bot has is removed from its own page, after asking", async () => {
  const at = host({})
  await place("", async () => {
    await click(button("Add Pixel art"))
    await ended(() => says("1 added"), "it is added")
  })
  await place(`item?id=${encodeURIComponent(SKILL.id)}`, async () => {
    await until(() => Boolean(button("Remove from Hermes")), "its page offers to remove it")
    await click(button("Remove from Hermes"))
    assert.deepEqual(at.of("/market/remove"), [], "it asks first")
    await click(button("Remove"))
    assert.deepEqual(at.of("/market/remove"), [{ id: SKILL.id, local: "it" }])
    await until(() => Boolean(button("Add to Hermes")), "it can be added again")
  })
})

test("a phone's header is the menu and the title, with no bot's face and no app search", async () => {
  host({})
  await db.profiles.put(profile("markethub"))
  try {
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/market"]}>
        <Routes>
          <Route path="/bot/:botId/*" element={<BotHubScreen />} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(() => says("Pixel art"), "the place is read")
        assert.equal(document.querySelector("main h1")?.textContent, "Marketplace")
        assert.ok(button("Open the menu"))
        assert.equal(button("Search Hermes"), null)
        assert.equal(document.querySelector('button[aria-label^="Hermes"]'), null)
      },
    )
  } finally {
    await db.profiles.clear()
  }
})

test("a host without the marketplace says so and offers nothing", async () => {
  host({}, [])
  await place("", async () => {
    assert.ok(says("Hermes’s host can’t add from the marketplace yet."))
    assert.equal(document.querySelector('[role="tablist"]'), null)
  })
})

test("a value the host says nothing about is read as secret and needed", () => {
  const item = marketItem({ ...SERVER, needs: [{ name: "X", default: "leak" }] })
  assert.deepEqual(item?.needs, [{ name: "X", label: "X", secret: true }])
  assert.equal(marketItem({ ...SERVER, kind: "theme" }), undefined)
})

test("a sign-in comes back to the bot and server it was started for, and nowhere else", async () => {
  const at = host({})
  const one = profile("signin")
  await db.profiles.put(one)
  try {
    const open = await startSignIn(one, "p1", "notion", "https://app.example")
    assert.equal(open, "https://notion.example/authorize?state=s1")
    const back = "https://app.example/mcp/callback/notion?code=c&state=s1"
    assert.deepEqual(returnOf(back), { name: "notion", state: "s1" })
    assert.equal(handedOver(handoffFor(back)), back)
    assert.equal(handedOver("gots://share?url=x"), undefined)

    const stranger = await deliverSignIn(back.replace("state=s1", "state=s2"))
    assert.equal(stranger.kind, "unclaimed")
    const other = await deliverSignIn(back.replace("/notion?", "/linear?"))
    assert.equal(other.kind, "refused")
    assert.deepEqual(at.of("/mcp/notion/access/callback"), [], "neither reached the host")

    assert.deepEqual(await deliverSignIn(back), { kind: "landed", profileId: "p1", name: "notion" })
    assert.deepEqual(at.of("/mcp/notion/access/callback"), [{ url: back }])
    assert.equal((await deliverSignIn(back)).kind, "unclaimed", "a code is spent once")
  } finally {
    await db.profiles.clear()
  }
})
