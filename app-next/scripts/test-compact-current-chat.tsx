import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Routes, Route, useLocation } from "react-router"
import { BotHubScreen } from "@/screens/bot-hub"
import { db, type Profile } from "@/lib/db"
import { click, find, mount, settle, until } from "./component-kit"

const profile: Profile = {
  id: "p1",
  name: "Hermes",
  baseUrl: "https://compact.invalid/v1",
  apiKey: "fixture",
  model: "",
  botId: "p1",
  createdAt: 1,
  updatedAt: 1,
}
function Where() {
  const loc = useLocation()
  return (
    <span data-test-address hidden>
      {loc.pathname + loc.search}
    </span>
  )
}
const address = () => find("[data-test-address]")?.textContent
const launcher = () => find('[data-compact-chat] button[data-slot="composer-field"]')
const textarea = () => find("form textarea") as HTMLTextAreaElement | null

test("Main and existing thread open their own writer and Back retains words without a host run", async () => {
  const realFetch = globalThis.fetch
  let runRequests = 0
  globalThis.fetch = (async (input, init) => {
    const path = new URL(String(input)).pathname
    if (init?.method === "POST" && (path.endsWith("/v1/runs") || path.endsWith("/workspace")))
      runRequests++
    const body = path.endsWith("/runs/live")
      ? { sessions: {}, waiting: {}, ended: {} }
      : path.endsWith("/messages")
        ? { object: "list", data: [] }
        : path.endsWith("/info")
          ? { features: ["sessions"], dictation: { ready: false } }
          : {}
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
  }) as typeof fetch
  await db.profiles.put(profile)
  await db.conversations.put({
    id: "thread1",
    profileId: "p1",
    hermesSessionId: "existing-1",
    title: "Existing thread",
    createdAt: 1,
    updatedAt: 2,
    changedAt: 1,
  })
  try {
    for (const route of ["/bot/p1/chat", "/bot/p1/threads/thread1"]) {
      await mount(
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route
              path="/bot/:botId/*"
              element={
                <>
                  <Where />
                  <BotHubScreen />
                </>
              }
            />
          </Routes>
        </MemoryRouter>,
        async () => {
          await until(() => !!launcher(), "compact launcher appears")
          assert.equal(textarea(), null)
          await click(launcher())
          await until(
            () => !!textarea() && address() === route + "?compose=1",
            "same conversation opens its real writer",
          )
          await act(async () => {
            Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
              textarea(),
              "A draft to keep",
            )
            textarea()?.dispatchEvent(new Event("input", { bubbles: true }))
          })
          await click(find('button[aria-label^="Back to"]'))
          await until(
            () => !!launcher() && address() === route,
            "Back returns to the same conversation",
          )
          assert.match(launcher()?.textContent ?? "", /A draft to keep/)
          await click(find('button[aria-label="Review and send"]'))
          await until(
            () => !!textarea() && address() === route + "?compose=1",
            "review opens writer instead of sending",
          )
          assert.equal(textarea()?.value, "A draft to keep")
          assert.equal(runRequests, 0, "opening or reviewing never starts a host run")
        },
      )
    }
    await mount(
      <MemoryRouter initialEntries={["/bot/p1/threads/thread1?compose=1"]}>
        <Routes>
          <Route
            path="/bot/:botId/*"
            element={
              <>
                <Where />
                <BotHubScreen />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(() => !!textarea(), "the directly restored writer draws")
        await click(find('button[aria-label^="Back to"]'))
        await until(
          () => !!launcher() && address() === "/bot/p1/threads/thread1",
          "close returns to the same conversation even without a writer history entry",
        )
        assert.equal(runRequests, 0)
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
    await db.conversations.clear()
  }
})

test("Threads launcher carries files and words through Back and review, clears only on Send", async () => {
  const realFetch = globalThis.fetch
  let runRequests = 0
  let uploaded = 0
  globalThis.fetch = (async (input, init) => {
    const url = new URL(String(input))
    const path = url.pathname
    let body: unknown = {}
    if (init?.method === "POST" && path.endsWith("/v1/runs")) {
      runRequests++
      body = { run_id: "r1" }
    } else if (init?.method === "POST" && path.endsWith("/attachments")) {
      uploaded++
      body = { path: `/uploads/${url.searchParams.get("name")}` }
    } else if (path.endsWith("/runs/live")) body = { sessions: {}, waiting: {}, ended: {} }
    else if (path.endsWith("/messages")) body = { data: [] }
    else if (path.endsWith("/info")) body = { features: ["sessions"], dictation: { ready: false } }
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })
  }) as typeof fetch
  await db.profiles.put(profile)
  const board = () => find("[data-start-box] textarea") as HTMLTextAreaElement | null
  const newPath = "/bot/p1/threads/new"
  const listPath = "/bot/p1/threads"
  try {
    await mount(
      <MemoryRouter initialEntries={[listPath]}>
        <Routes>
          <Route
            path="/bot/:botId/*"
            element={
              <>
                <Where />
                <BotHubScreen />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(() => !!board(), "the Threads board is ready")
        await click(find('button[aria-label="Add a photo, file or skill"]'))
        const picker = find('[role="dialog"][aria-label="Add to your message"]')
        const input = [...(picker?.querySelectorAll("label") ?? [])]
          .find((label) => label.textContent?.trim() === "Files")
          ?.querySelector("input") as HTMLInputElement
        assert.ok(input, "the actual file picker is present")
        Object.defineProperty(input, "files", {
          value: [new File(["hello"], "notes.txt", { type: "text/plain" })],
          configurable: true,
        })
        await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })))
        await settle()
        await click(board())
        await until(
          () => !!textarea() && address() === newPath,
          "the existing new thread writer opens",
        )
        assert.ok(find('button[aria-label="Take notes.txt out"]'), "the file arrives in the writer")
        await act(async () => {
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
            textarea(),
            "Carry these notes",
          )
          textarea()?.dispatchEvent(new Event("input", { bubbles: true }))
        })
        await click(find('button[aria-label^="Back to"]'))
        await until(
          () => address() === listPath && board()?.value === "Carry these notes",
          "Back carries edited words to the board",
        )
        assert.equal(runRequests, 0, "no send on opening or Back")
        assert.equal(uploaded, 0, "no attachment uploaded on preview")
        await click(find('button[aria-label="Review and send"]'))
        await until(
          () => !!textarea() && address() === newPath,
          "review reopens the existing writer",
        )
        assert.equal(textarea()?.value, "Carry these notes")
        assert.ok(
          find('button[aria-label="Take notes.txt out"]'),
          "the file survives Back and reopening",
        )
        assert.equal(runRequests, 0)
        await click(find('button[aria-label="Send"]'))
        await until(() => runRequests === 1, "the explicit Send runs only once")
        await until(
          () => address() !== newPath,
          "the native writer hands over to its new conversation",
        )
        await click(find('button[aria-label^="Back to"]'))
        await until(
          () => address() === listPath && board()?.value === "",
          "an accepted Send clears staged draft from the board",
        )
        assert.equal(find('button[aria-label="Review and send"]'), null)
        assert.equal(uploaded, 1)
      },
    )
  } finally {
    globalThis.fetch = realFetch
    await db.profiles.clear()
    await db.conversations.clear()
  }
})
