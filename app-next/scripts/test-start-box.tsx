/**
 * The start box: one row of choices, the composer's box under it, the target chip, files, and the
 * choice each place and bot remembers.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useState } from "react"
import { BookOpenTextIcon, FolderIcon, ScaleIcon } from "lucide-react"

import { BOTS } from "@/components/bots"
import { HubScope } from "@/components/hub-scope"
import { StartBox, StartButton, useStartChoice, type StartChoice } from "@/components/start-box"
import { click, find, mount, settle } from "./component-kit"

const CHOICES: StartChoice[] = [
  { id: "learn", label: "Learn", icon: BookOpenTextIcon },
  { id: "compare", label: "Compare", icon: ScaleIcon, tone: "red" },
]

const ONE: StartChoice[] = [{ id: "learn", label: "Learn", icon: BookOpenTextIcon }]

function Demo({
  choices = CHOICES,
  bot = "p1",
  place = "research",
  off,
}: {
  choices?: StartChoice[]
  bot?: string
  place?: string
  off?: boolean
}) {
  const [choice, setChoice] = useStartChoice(bot, place, choices)
  const [text, setText] = useState("")
  return (
    <HubScope bot={BOTS[0]}>
      <StartBox
        choices={choices}
        value={choice}
        onChoice={setChoice}
        choicesOff={off}
        text={text}
        onText={setText}
        placeholder="Say"
        after={(typed) => (typed ? <StartButton>Start</StartButton> : null)}
      />
    </HubScope>
  )
}

async function type(text: string) {
  const input = find("textarea") as HTMLTextAreaElement
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
    set?.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}

const radios = () => [...document.querySelectorAll('[role="radiogroup"] [role="radio"]')]

test("one choice draws no row, two choices draw the row", async () => {
  await mount(<Demo choices={ONE} />, async () => {
    assert.equal(find('[role="radiogroup"]'), null)
  })
  await mount(<Demo />, async () => {
    assert.equal(radios().length, 2)
    assert.equal(find('[role="radiogroup"]')?.getAttribute("aria-label"), "What to start")
    assert.equal(radios()[0].getAttribute("aria-checked"), "true")
  })
})

test("a press picks a choice and arrow keys move and pick", async () => {
  await mount(<Demo />, async () => {
    await click(radios()[1])
    assert.equal(radios()[1].getAttribute("aria-checked"), "true")
    assert.equal(radios()[0].getAttribute("aria-checked"), "false")

    await act(async () => {
      radios()[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))
    })
    await settle()
    assert.equal(radios()[0].getAttribute("aria-checked"), "true")
    assert.equal(document.activeElement, radios()[0])

    await act(async () => {
      radios()[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }))
    })
    await settle()
    assert.equal(radios()[1].getAttribute("aria-checked"), "true")
    assert.equal(document.activeElement, radios()[1])
  })
})

test("the typed words stay when the choice switches", async () => {
  await mount(<Demo />, async () => {
    await type("Rust or Go?")
    assert.equal((find("textarea") as HTMLTextAreaElement).value, "Rust or Go?")
    await click(radios()[1])
    assert.equal((find("textarea") as HTMLTextAreaElement).value, "Rust or Go?")
  })
})

test("the choice is remembered per bot and place", async () => {
  localStorage.clear()
  try {
    await mount(<Demo />, async () => {
      await click(radios()[1])
      assert.equal(localStorage.getItem("gots:start:p1:research"), "compare")
    })
    await mount(<Demo />, async () => {
      assert.equal(radios()[1].getAttribute("aria-checked"), "true")
    })
    await mount(<Demo bot="p2" />, async () => {
      assert.equal(radios()[0].getAttribute("aria-checked"), "true")
    })
  } finally {
    localStorage.clear()
  }
})

test("a faded row takes no press, and the note stays in words", async () => {
  await mount(
    <HubScope bot={BOTS[0]}>
      <StartBox
        choices={CHOICES}
        value="learn"
        onChoice={() => assert.fail("a selection was taken")}
        choicesOff
        note="Hermes can’t research yet: no key"
        text=""
        placeholder="Say"
      />
    </HubScope>,
    async () => {
      assert.equal(find('[role="radiogroup"]')?.getAttribute("aria-disabled"), "true")
      await click(radios()[1])
      assert.equal(radios()[0].getAttribute("aria-checked"), "true")
      assert.match(document.body.textContent ?? "", /Hermes can’t research yet: no key/)
    },
  )
})

test("files and a target chip sit above the box, and the file's remove presses", async () => {
  let removed = 0
  await mount(
    <HubScope bot={BOTS[0]}>
      <StartBox
        choices={CHOICES}
        value="learn"
        text="Make a list"
        placeholder="Say"
        files={[{ name: "notes.txt", onRemove: () => removed++ }]}
        target={<StartBox.Target icon={FolderIcon} name="Gots" label="Project: Gots" />}
      />
    </HubScope>,
    async () => {
      assert.match(document.body.textContent ?? "", /notes\.txt/)
      assert.ok(find('button[aria-label="Project: Gots"]'))
      await click(find('button[aria-label="Remove notes.txt"]'))
      assert.equal(removed, 1)
    },
  )
})

test("the end button appears only once there are words", async () => {
  await mount(<Demo />, async () => {
    assert.equal(
      [...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Start"),
      false,
    )
    await type("Find out")
    assert.ok([...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Start"))
  })
})
