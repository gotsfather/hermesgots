/**
 * The app's history has one root: Chats (ADR 0213). Every row of the menu opens on top of it, a press
 * from deep inside a section puts the stack back to it, a press on the row already open is no move at
 * all, and an address opened cold — a notification's chat, a share, a reload — is given it behind.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"
import { MemoryRouter, Route, Routes } from "react-router"

import { Home } from "@/App"
import { ConversationList } from "@/components/conversation-list"
import { db } from "@/lib/db"
import { depth, menuPress, seedRoot, useNav } from "@/lib/nav"

import {
  Nav,
  Path,
  atDepth,
  atWidth,
  botProfile,
  click,
  json,
  mount,
  nav,
  seedSettings,
  settle,
  path,
  until,
} from "./component-kit.tsx"

/**
 * The menu's rows, as the sidebar draws them, over a screen the test drives: the stack rules below
 * are the rule's own, and the case before them is the real sidebar proving its rows land here.
 */
function Menu() {
  const { place } = useNav()
  return (
    <nav>
      <a href="/code" onClick={menuPress(place, "/code")}>
        Code
      </a>
      <a href="/settings" onClick={menuPress(place, "/settings")}>
        Settings
      </a>
      <a href="/chat" onClick={menuPress(place, "/chat")}>
        Chat
      </a>
    </nav>
  )
}

/** A screen's control back to its parent, as a chat's "Back to <bot>" is. */
function Parent() {
  const { up } = useNav()
  return (
    <button type="button" onClick={() => up("/settings")}>
      Back to Settings
    </button>
  )
}

async function press(label: string) {
  const row = [...document.querySelectorAll("a")].find((each) => each.textContent === label)
  assert.ok(row, `the ${label} row stands in the menu`)
  await click(row)
}

const menu = (entries: string[]) => (
  <MemoryRouter initialEntries={entries}>
    <Menu />
    <Nav />
    <Routes>
      <Route path="*" element={null} />
    </Routes>
  </MemoryRouter>
)

test("a menu row opens on top of Chats", async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    // Nothing runs and nothing waits on this host: the sidebar's poll lands empty rather than failed.
    if (url.pathname.endsWith("/runs/live")) return json({})
    return json({ error: { message: "no route" } }, 404)
  }) as unknown as typeof fetch
  await seedSettings({ botChatV1: false })
  await db.profiles.clear()
  await db.profiles.put(botProfile("bot-main", { id: "bot-1", name: "Mainly" }))
  const history = atDepth(0)
  try {
    await mount(
      <MemoryRouter initialEntries={["/chat"]}>
        <ConversationList />
        <Nav />
        <Routes>
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await until(
          async () => Boolean(document.querySelector('[data-sidebar-row="code"]')),
          "the menu's Code row",
        )
        await click(document.querySelector('[data-sidebar-row="code"]'))
        assert.equal(nav(), "PUSH:/code", "the row is pushed over Chats, not put in its place")
      },
    )
  } finally {
    history.restore()
  }
})

test("a press from deep inside a section puts the stack back to Chats, then opens the row", async () => {
  const history = atDepth(2)
  try {
    await mount(menu(["/chat", "/settings", "/settings/speech"]), async () => {
      await press("Code")
      assert.deepEqual(history.backs, [2], "every entry of the section is stepped back")
      await act(async () => {
        window.dispatchEvent(new Event("popstate"))
      })
      await settle()
      assert.equal(nav(), "PUSH:/code", "and the row opens over the root behind it")
    })
  } finally {
    history.restore()
  }
})

test("a press on the Chat row steps back to the root rather than opening a second one", async () => {
  const history = atDepth(2)
  try {
    await mount(menu(["/chat", "/settings", "/settings/speech"]), async () => {
      const before = nav()
      await press("Chat")
      assert.deepEqual(history.backs, [2], "the stack is stepped back to the entry holding Chats")
      assert.equal(nav(), before, "and nothing is opened over it")
    })
  } finally {
    history.restore()
  }
})

test("a press on the row already open is no move at all", async () => {
  const history = atDepth(1)
  try {
    await mount(menu(["/chat", "/code"]), async () => {
      const before = nav()
      await press("Code")
      assert.deepEqual(history.backs, [], "nothing is stepped back")
      assert.equal(nav(), before, "and nothing is opened")
    })
  } finally {
    history.restore()
  }
})

test("a control from the first step opens its parent in its place", async () => {
  const history = atDepth(1)
  try {
    await mount(
      <MemoryRouter initialEntries={["/chat", "/c/abc"]}>
        <Parent />
        <Nav />
        <Routes>
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
      async () => {
        await click(document.querySelector("button"))
        assert.deepEqual(history.backs, [], "nothing is stepped back onto the root")
        assert.equal(nav(), "REPLACE:/settings", "the parent takes the cold entry's place")
      },
    )
  } finally {
    history.restore()
  }
})

test("a control from a screen the app opened steps back to it", async () => {
  const history = atDepth(2)
  try {
    await mount(
      <MemoryRouter initialEntries={["/chat", "/c/abc"]}>
        <Parent />
        <Nav />
        <Routes>
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
      async () => {
        const before = nav()
        await click(document.querySelector("button"))
        assert.deepEqual(history.backs, [1], "the parent it opened from stands behind it")
        assert.equal(nav(), before, "and nothing is opened in its place")
      },
    )
  } finally {
    history.restore()
  }
})

test("the app lands on Chats in either layout", async () => {
  globalThis.fetch = (async () => json({})) as unknown as typeof fetch
  for (const botChatV1 of [false, true])
    await atWidth(1024, async () => {
      await seedSettings({ botChatV1, activeProfileId: "bot-1" })
      await db.profiles.clear()
      await db.profiles.put(botProfile("bot-main", { id: "bot-1", name: "Mainly" }))
      await db.conversations.clear()
      await mount(
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route index element={<Home />} />
            <Route path="/chat" element={<Path />} />
          </Routes>
        </MemoryRouter>,
        async () => {
          await until(
            async () => path() === "/chat",
            `the app's Chat list, with Bot Chat v1 ${botChatV1 ? "on" : "off"}`,
          )
        },
      )
    })()
})

test("the app's own start address is the root, and nothing stands behind it", async () => {
  try {
    // The app is launched at `/`, which is Chats under its other name: the entry is the root already,
    // so seeding must not push a second copy of it behind the screen the reader lands on.
    window.history.replaceState(null, "", "/")
    seedRoot()
    assert.equal(window.location.pathname, "/chat", "the start address is the root's own")
    assert.equal(depth(), 0, "with nothing behind it, so the press there arms the exit")
  } finally {
    window.history.replaceState(null, "", "/")
  }
})

test("an address opened cold gets Chats behind it", async () => {
  try {
    window.history.replaceState(null, "", "/c/abc")
    seedRoot()
    assert.equal(window.location.pathname, "/c/abc", "the chat is still the address that opened")
    assert.equal(depth(), 1, "with the root standing behind it")
    window.history.back()
    await until(async () => window.location.pathname === "/chat", "the root behind the chat")
  } finally {
    window.history.replaceState(null, "", "/")
  }
})
