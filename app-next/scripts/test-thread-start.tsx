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
