import assert from "node:assert/strict"
import test from "node:test"
import { act, useState } from "react"
import { DeviceProvider } from "@/components/responsive"
import { useThreadStart, type ThreadsSend } from "@/components/thread-start"
import { click, find, mount, until } from "./component-kit"

const sent: { text: string; extra?: ThreadsSend }[] = []
const notes: string[] = []
function Starter({ missing = false, blocked }: { missing?: boolean; blocked?: string }) {
  const [project, setProject] = useState<{ id: string; name: string } | undefined>(
    missing ? undefined : { id: "gots", name: "Gots" },
  )
  const starter = useThreadStart({
    botName: "Hermes",
    fixedCode: true,
    onNew: () => {
      throw new Error("Code must not become a plain thread")
    },
    onStartWith: () => {
      throw new Error("Code mic must retain its project")
    },
    tell: (text) => notes.push(text),
    code: {
      projects: [{ id: "gots", name: "Gots" }],
      project,
      onProject: setProject,
      blocked,
      onStart: (text, extra) => sent.push({ text, extra }),
    },
  })
  return (
    <>
      {starter.dock}
      {starter.over}
    </>
  )
}
async function type(words: string) {
  await act(async () => {
    const field = find("textarea")
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, words)
    field?.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

test("a fixed code start keeps the draft until a project is picked, then sends in the chosen mode", async () => {
  sent.length = 0
  notes.length = 0
  await mount(
    <DeviceProvider device="phone">
      <Starter missing />
    </DeviceProvider>,
    async () => {
      await type("Build it")
      await click(find('form button[type="submit"]'))
      assert.deepEqual(notes, ["Choose a project first"])
      assert.equal((find("textarea") as HTMLTextAreaElement).value, "Build it")
      assert.equal(sent.length, 0)
      await click(find('button[aria-label="Project: Choose a project"]'))
      await click(find('[role="dialog"][aria-label="Select Project"] button'))
      await until(
        () => !find('[role="dialog"][aria-label="Select Project"]'),
        "the project picker closes",
      )
      await click(find('button[aria-label^="Add a photo"]'))
      await click(find('[role="tab"]'))
      await click(find('button[aria-label^="Add a photo"]'))
      await until(() => !find('[role="dialog"][aria-label="Add to your message"]'), "add closes")
      await click(find('form button[type="submit"]'))
      assert.deepEqual(sent, [{ text: "Build it", extra: { projectName: "Gots", mode: "plan" } }])
      assert.equal((find("textarea") as HTMLTextAreaElement).value, "")
      assert.equal(find('[role="radio"]'), null, "sending cannot reveal the type choice")
    },
  )
})

test("a files-only code start hands the staged file to the session", async () => {
  sent.length = 0
  await mount(
    <DeviceProvider device="phone">
      <Starter />
    </DeviceProvider>,
    async () => {
      await click(find('button[aria-label^="Add a photo"]'))
      const input = find('input[type="file"]')
      assert.ok(input)
      const file = new File(["sidebar change"], "request.txt", { type: "text/plain" })
      await act(async () => {
        Object.defineProperty(input, "files", { configurable: true, value: [file] })
        input.dispatchEvent(new Event("change", { bubbles: true }))
      })
      await until(
        () => Boolean(find('button[aria-label="Remove request.txt"]')),
        "the file is staged",
      )
      await click(find('form button[type="submit"]'))
      assert.equal(sent.length, 1)
      assert.equal(sent[0].text, "")
      assert.deepEqual(sent[0].extra?.files, [file])
      assert.equal(sent[0].extra?.projectName, "Gots")
      assert.equal(sent[0].extra?.mode, "auto")
    },
  )
})

test("the Code mic retains the project and default Auto mode", async () => {
  sent.length = 0
  await mount(
    <DeviceProvider device="phone">
      <Starter />
    </DeviceProvider>,
    async () => {
      const mic = find('button[aria-label="Talk"]')
      assert.ok(mic, "the shared start mic")
      await click(mic)
      assert.equal(sent.length, 1)
      assert.equal(sent[0].extra?.projectName, "Gots")
      assert.equal(sent[0].extra?.mode, "auto")
      assert.equal(sent[0].extra?.with, "talk")
    },
  )
})

test("a code start held back for a repository says so and keeps the words", async () => {
  sent.length = 0
  notes.length = 0
  await mount(
    <DeviceProvider device="phone">
      <Starter blocked="Select a repository to start a session." />
    </DeviceProvider>,
    async () => {
      await type("Build it")
      await click(find('form button[type="submit"]'))
      assert.deepEqual(notes, ["Select a repository to start a session."])
      assert.equal((find("textarea") as HTMLTextAreaElement).value, "Build it")
      assert.equal(sent.length, 0, "nothing started")
    },
  )
})

test("the shared start box draws the thinking chip and a disabled Send before typing", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    const body = url.pathname.endsWith("/v1/capabilities")
      ? { features: { run_submission: true, run_events_sse: true, model_options: true } }
      : {}
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    })
  }) as typeof fetch
  try {
    await mount(
      <DeviceProvider device="phone">
        <LinkedStarter />
      </DeviceProvider>,
      async () => {
        const controls = find("[data-slot='composer-controls']")
        if (!controls) throw new Error("no controls row")
        const chipSel = 'button[aria-label^="How hard it thinks"]'
        await until(
          () => Boolean(find(chipSel)) && Boolean(find('button[aria-label="Send"]')),
          "the thinking chip beside + and Send standing in the row",
        )
        const chip = find(chipSel)
        assert.ok(chip && controls.contains(chip), "the thinking chip sits on the controls row")
        const send = find('button[aria-label="Send"]') as HTMLButtonElement | null
        if (!send) throw new Error("Send stands in the row before any words are typed")
        assert.equal(send.disabled, true, "muted while the box is empty")
        const talk = find('button[aria-label="Talk"]')
        if (!talk) throw new Error("no mic")
        assert.ok(
          Boolean(talk.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING),
          "the mic sits before Send",
        )
      },
    )
  } finally {
    globalThis.fetch = realFetch
  }
})

test("a board code start box puts the repository icon between + and the thinking chip", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    const body = url.pathname.endsWith("/v1/capabilities")
      ? { features: { run_submission: true, run_events_sse: true, model_options: true } }
      : {}
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    })
  }) as typeof fetch
  let opened = 0
  try {
    await mount(
      <DeviceProvider device="phone">
        <LinkedStarter onFullScreen={() => (opened += 1)} />
      </DeviceProvider>,
      async () => {
        const chipSel = 'button[aria-label^="How hard it thinks"]'
        await until(
          () => Boolean(find('button[aria-label="Choose repositories"]')) && Boolean(find(chipSel)),
          "the repository icon and the thinking chip draw",
        )
        const plus = find('button[aria-label^="Add a photo"]')
        const pill = find('button[aria-label="Choose repositories"]')
        const think = find(chipSel)
        if (!plus || !pill || !think) throw new Error("the controls draw")
        assert.equal(pill.textContent?.trim(), "", "the repository button is an icon alone")
        assert.ok(pill.querySelector("svg"), "the repository button wears an icon")
        assert.ok(
          plus.compareDocumentPosition(pill) & Node.DOCUMENT_POSITION_FOLLOWING,
          "the repository icon sits after +",
        )
        assert.ok(
          pill.compareDocumentPosition(think) & Node.DOCUMENT_POSITION_FOLLOWING,
          "the repository icon sits before the thinking chip",
        )
        await click(pill)
        assert.equal(opened, 1, "the repository button calls its opener")
      },
    )
    await mount(
      <DeviceProvider device="phone">
        <LinkedStarter fixedCode={false} onFullScreen={() => (opened += 1)} />
      </DeviceProvider>,
      async () => {
        await until(
          () => Boolean(find('button[aria-label^="How hard it thinks"]')),
          "the thinking chip draws",
        )
        assert.equal(
          find('button[aria-label="Choose repositories"]'),
          null,
          "a thread composer draws no repository icon",
        )
      },
    )
  } finally {
    globalThis.fetch = realFetch
  }
})

test("the board composer packs its three leading icons at the mic-to-Send spacing", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    const body = url.pathname.endsWith("/v1/capabilities")
      ? { features: { run_submission: true, run_events_sse: true, model_options: true } }
      : {}
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    })
  }) as typeof fetch
  const chipSel = 'button[aria-label^="How hard it thinks"]'
  try {
    await mount(
      <DeviceProvider device="phone">
        <LinkedStarter onFullScreen={() => undefined} />
      </DeviceProvider>,
      async () => {
        await until(
          () => Boolean(find('button[aria-label="Choose repositories"]')) && Boolean(find(chipSel)),
          "the repository icon and the thinking chip draw",
        )
        const repo = find('button[aria-label="Choose repositories"]')
        const chip = find(chipSel)
        if (!repo || !chip) throw new Error("three leading controls draw")
        const holder = chip.parentElement?.parentElement
        if (!holder) throw new Error("no chip wrapper")
        assert.ok(
          repo.classList.contains("-ml-4"),
          "the repository icon pulls in to the mic-to-Send icon gap",
        )
        assert.ok(
          holder.classList.contains("-ml-[9px]"),
          "the chip pulls in to the mic-to-Send icon gap",
        )
        assert.ok(!holder.classList.contains("ml-1"), "no loose margin stands in the row")
      },
    )
    await mount(
      <DeviceProvider device="phone">
        <LinkedStarter />
      </DeviceProvider>,
      async () => {
        await until(() => Boolean(find(chipSel)), "the thinking chip draws beside +")
        const chip = find(chipSel)
        if (!chip) throw new Error("no chip")
        const holder = chip.parentElement?.parentElement
        if (!holder) throw new Error("no chip wrapper")
        assert.ok(
          holder.classList.contains("-ml-1.5"),
          "a two-control row keeps the chip pulled in against +",
        )
        assert.ok(!holder.classList.contains("-ml-[9px]"), "and adds no board-row margin")
      },
    )
  } finally {
    globalThis.fetch = realFetch
  }
})

/** The same start box with the connection a linked host hands it. */
function LinkedStarter({
  fixedCode = true,
  onFullScreen,
}: {
  fixedCode?: boolean
  onFullScreen?: () => void
}) {
  const starter = useThreadStart({
    botName: "Hermes",
    botId: "linked",
    connection: { server: "http://thread-level.test", key: "k" },
    fixedCode,
    onFullScreen,
    onNew: () => undefined,
    onStartWith: () => undefined,
    tell: () => undefined,
    code: {
      projects: [{ id: "gots", name: "Gots" }],
      project: { id: "gots", name: "Gots" },
      onProject: () => undefined,
      onStart: () => undefined,
    },
  })
  return starter.dock
}
