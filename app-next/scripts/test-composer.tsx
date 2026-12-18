/**
 * The composer's own layout: words that outgrow the controls' row move above them and grow there,
 * and the controls keep the bottom row; a coding session's mode sits on + as its badge.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act, useState } from "react"
import { BotIcon, SparklesIcon } from "lucide-react"

import { BOTS } from "@/components/bots"
import { Composer } from "@/components/composer"
import { HubScope } from "@/components/hub-scope"
import { PickMenu } from "@/components/pick-menu"
import { pickMarks, pickToken } from "@/chat-next/pick-token"
import { usePicks } from "@/screens/use-picks"
import { click, find, mount, settle } from "./component-kit"

/** The box and its controls' widths, since jsdom has no layout to measure them. */
function withLayout(box: number) {
  const wasWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")
  const wasRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "getBoundingClientRect")
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === "FORM" ? box : 0
    },
  })
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const words = this.tagName === "SPAN" ? (this.textContent?.trim() ?? "") : ""
    const stacked = this.closest("form")?.classList.contains("flex-wrap") ?? false
    const boxed = this.getAttribute("data-slot") === "composer-field"
    const width =
      this.tagName === "FORM"
        ? box
        : this.tagName === "TEXTAREA" || boxed
          ? stacked
            ? box
            : 170
          : this.tagName === "BUTTON"
            ? 44
            : this.tagName === "SPAN"
              ? words
                ? words.length * 8 + 24
                : [...this.children].filter((child) => child.tagName === "BUTTON").length * 44 +
                  Math.max(0, this.children.length - 1) * 2
              : 44
    const height = this.tagName === "FORM" ? (stacked ? 88 : 44) : 44
    const top =
      this.tagName === "TEXTAREA" || boxed
        ? 4
        : this.tagName === "BUTTON" || this.tagName === "SPAN"
          ? stacked
            ? 52
            : 4
          : 0
    const left =
      this.tagName === "TEXTAREA" || boxed
        ? stacked
          ? 4
          : 121
        : this.classList.contains("ml-auto")
          ? 310
          : 4
    return {
      width,
      height,
      top,
      left,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON() {},
    } as DOMRect
  }
  return () => {
    if (wasWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", wasWidth)
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
    if (wasRect) Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", wasRect)
    else delete (HTMLElement.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect
  }
}

async function type(text: string) {
  const input = find("form textarea") as HTMLTextAreaElement
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
    set?.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await settle()
}

/** Fires every live ResizeObserver, as a browser does when a watched box changes size. */
function reportResize() {
  const watchers = (globalThis as unknown as { __resizeObservers: { report: () => void }[] })
    .__resizeObservers
  for (const one of watchers) one.report()
}

/** Records Web Animations instead of running them, since jsdom has no animation clock. */
function withAnimations() {
  const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate")
  const calls: { el: HTMLElement; frames: Keyframe[]; timing: KeyframeAnimationOptions }[] = []
  const animate = function (
    this: HTMLElement,
    frames: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions,
  ) {
    calls.push({
      el: this,
      frames: Array.isArray(frames) ? (frames as Keyframe[]) : [],
      timing: typeof options === "number" ? { duration: options } : (options ?? {}),
    })
    return { cancel() {}, finished: Promise.resolve() } as unknown as Animation
  }
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    writable: true,
    value: animate,
  })
  return {
    calls,
    restore() {
      if (was) Object.defineProperty(HTMLElement.prototype, "animate", was)
      else delete (HTMLElement.prototype as { animate?: unknown }).animate
    },
  }
}

function Box({ start = "" }: { start?: string }) {
  const [value, setValue] = useState(start)
  return (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value={value} onChange={setValue} mode="auto" />
    </HubScope>
  )
}

function ToolsBox({ start }: { start: string }) {
  const [value, setValue] = useState(start)
  const [wide, setWide] = useState(true)
  return (
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer
        botName="Hermes"
        value={value}
        onChange={setValue}
        tools={
          <span className="inline-flex h-9 items-center px-2.5 text-xs">
            {wide ? "Accept edits" : "Auto"}
          </span>
        }
      />
      <button type="button" onClick={() => setWide((was) => !was)}>
        switch width
      </button>
    </HubScope>
  )
}

test("words that outgrow the controls' row move above them and keep focus", async () => {
  const back = withLayout(360)
  try {
    await mount(<Box />, async () => {
      const form = () => find("form") as HTMLFormElement
      const field = find("form textarea") as HTMLTextAreaElement
      const line = () => find('[data-slot="composer-field"]') as HTMLElement
      await act(async () => field.focus())
      await settle()
      assert.equal(document.activeElement, field)
      assert.ok(
        line().classList.contains("order-first"),
        "a box in use is two rows, whatever the words' length",
      )
      await type("x".repeat(30))
      assert.ok(form().classList.contains("flex-wrap"), "the row wraps")
      assert.ok(line().classList.contains("order-first"), "long words take the line above")
      assert.ok(line().classList.contains("w-full"), "and grow across it")
      assert.equal(find("form textarea"), field, "the textarea is not remounted")
      assert.equal(document.activeElement, field, "and keeps focus")
      const end = form().lastElementChild as HTMLElement
      assert.ok(end.classList.contains("ml-auto"), "Send is pushed past the empty gap")
      assert.ok(end.querySelector('[aria-label="Send"]'), "Send stays below")
      assert.ok(
        form().querySelector('[aria-label="Add a photo, file or skill. Mode: Auto"]'),
        "the + badge stays below",
      )
      await type("short")
      assert.ok(
        line().classList.contains("order-first"),
        "short words keep their own row while the field is in use",
      )
      assert.equal(find("form textarea"), field, "the same field stays")
      assert.equal(document.activeElement, field, "and keeps focus too")
      // Left with nothing in it, the box folds back to one row.
      await type("")
      await act(async () => field.blur())
      await settle()
      assert.ok(!line().classList.contains("order-first"), "an empty box left alone is one row")
    })
  } finally {
    back()
  }
})

test("the wrapped words sit tight above the controls row", async () => {
  const back = withLayout(360)
  try {
    await mount(<Box />, async () => {
      const line = () => find('[data-slot="composer-field"]') as HTMLElement
      await type("x".repeat(30))
      assert.ok(line().classList.contains("order-first"))
      assert.ok(line().classList.contains("pb-0.5"), "the words sit close above the controls")
      assert.ok(!line().classList.contains("py-2.5"), "no extra room under the last line")
      await type("short")
      assert.ok(line().classList.contains("py-2.5"), "inline words keep the box centred")
    })
  } finally {
    back()
  }
})

test("a line break keeps the words above the controls", async () => {
  const back = withLayout(360)
  try {
    await mount(<Box />, async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      const line = find('[data-slot="composer-field"]') as HTMLElement
      field.focus()
      await type("a\nb")
      assert.ok(line.classList.contains("order-first"))
      assert.equal(find("form textarea"), field)
      assert.equal(document.activeElement, field)
    })
  } finally {
    back()
  }
})

test("a control that changes width leaves a box in use on its two rows", async () => {
  const back = withLayout(360)
  try {
    await mount(<ToolsBox start={"x".repeat(20)} />, async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      const line = () => find('[data-slot="composer-field"]') as HTMLElement
      await act(async () => field.focus())
      await settle()
      assert.ok(line().classList.contains("order-first"), "the words take their own row")
      await click(
        [...document.querySelectorAll("button")].find((b) => b.textContent === "switch width") ??
          null,
      )
      await act(async () => reportResize())
      await settle()
      assert.ok(
        line().classList.contains("order-first"),
        "and keep it as the control beside them changes width",
      )
      assert.equal(document.activeElement, field)
    })
  } finally {
    back()
  }
})

test("a coding session's box wears the mode on + and names it in the label", async () => {
  for (const [mode, word, look] of [
    ["auto", "Auto", "bg-info"],
    ["plan", "Plan", "bg-merged"],
    ["accept_edits", "Accept edits", "bg-background"],
  ] as const) {
    await mount(
      <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
        <Composer botName="Hermes" value="" mode={mode} />
      </HubScope>,
      async () => {
        const plus = find(`[aria-label="Add a photo, file or skill. Mode: ${word}"]`)
        assert.ok(plus, `the + label names ${word}`)
        const badge = plus?.querySelector("span")
        assert.equal(badge?.getAttribute("aria-hidden"), "true", "the badge is not read twice")
        assert.ok(badge?.classList.contains("size-[18px]"), "an 18px badge")
        assert.ok(badge?.classList.contains(look), `the ${word} badge colour`)
        assert.ok(badge?.querySelector("svg"), "with the mode's icon")
      },
    )
  }
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="" />
    </HubScope>,
    async () => {
      const plus = find('[aria-label="Add a photo, file or skill"]')
      assert.ok(plus, "without a mode the label is plain")
      assert.equal(plus?.querySelector("span"), null, "and no badge sits on +")
    },
  )
})

test("the move to the line above animates the box and controls, unless motion is reduced", async () => {
  const back = withLayout(360)
  const anim = withAnimations()
  const wasReduced = (globalThis as { __reducedMotion?: boolean }).__reducedMotion
  try {
    await mount(<Box />, async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      const form = find("form") as HTMLFormElement
      const line = () => find('[data-slot="composer-field"]') as HTMLElement
      await type("x".repeat(30))
      assert.ok(line().classList.contains("order-first"))
      assert.equal(anim.calls.length, 4, "the box, the field and its two controls animate")
      const formCall = anim.calls.find((one) => one.el === form)
      assert.equal(formCall?.frames[0].height, "44px", "the box starts at its old height")
      assert.equal(formCall?.frames[1].height, "88px", "and ends at its new one")
      const fieldCall = anim.calls.find((one) => one.el === line())
      assert.equal(fieldCall?.frames[0].width, "170px", "the field starts in its room")
      assert.equal(fieldCall?.frames[1].width, "360px", "and grows across the box")
      assert.equal(fieldCall?.frames[0].transform, "translate(117px, 0px)", "and slides home")
      const plus = anim.calls.find(
        (one) => one.el.getAttribute("aria-label") === "Add a photo, file or skill. Mode: Auto",
      )
      assert.equal(plus?.frames[0].transform, "translate(0px, -48px)", "the controls step down")
      for (const one of anim.calls)
        assert.equal(one.timing.easing, "cubic-bezier(0.22, 1, 0.36, 1)")
      ;(globalThis as { __reducedMotion?: boolean }).__reducedMotion = true
      anim.calls.length = 0
      await type("short")
      assert.equal(anim.calls.length, 0, "reduced motion snaps without animating")
      assert.ok(!line().classList.contains("order-first"))
      assert.equal(find("form textarea"), field)
    })
  } finally {
    if (wasReduced === undefined)
      delete (globalThis as { __reducedMotion?: boolean }).__reducedMotion
    else (globalThis as { __reducedMotion?: boolean }).__reducedMotion = wasReduced
    anim.restore()
    back()
  }
})

test("the mic stays beside the send or stop button", async () => {
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="hello" />
    </HubScope>,
    async () => {
      const talk = find('[aria-label="Talk"]')
      const send = find('[aria-label="Send"]')
      assert.ok(talk, "the mic stays once words are typed")
      assert.ok(send, "and Send is beside it")
      assert.equal(talk?.nextElementSibling, send, "the mic sits left of Send")
    },
  )
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="" busy />
    </HubScope>,
    async () => {
      assert.ok(find('[aria-label="Talk"]'), "the mic stays while the bot works")
      assert.ok(find('[aria-label="Stop Hermes"]'), "and Stop is beside it")
    },
  )
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="next please" busy />
    </HubScope>,
    async () => {
      assert.ok(find('[aria-label="Talk"]'), "and while a message is queued")
      assert.ok(find('[aria-label="Send next"]'), "the mic sits beside Send next")
    },
  )
})

test("the picker's rows stay plain while a matched token is accented in the field", async () => {
  await mount(
    <HubScope bot={BOTS[0]}>
      <PickMenu
        label="Point at a thread or a bot"
        items={[
          { key: "skill:plan", name: "plan", sub: "Plans the work first", icon: SparklesIcon },
          { key: "bot:scout", name: "Scout", sub: "Bot", icon: BotIcon },
        ]}
        onPick={() => {}}
      />
    </HubScope>,
    async () => {
      const rows = [...document.querySelectorAll('[role="option"]')]
      assert.equal(rows.length, 2)
      for (const row of rows) {
        const name = row.querySelector(".font-medium")
        assert.ok(name, "a row's name is plain")
        assert.ok(!name.classList.contains("text-(--hub-fg)"), "and carries no accent")
      }
    },
  )
})

test("matched tokens are accented in the field while normal words stay plain", async () => {
  const value = "run /plan and ask @Scout now"
  const marks = [
    { start: value.indexOf("/plan"), end: value.indexOf("/plan") + "/plan".length },
    { start: value.indexOf("@Scout"), end: value.indexOf("@Scout") + "@Scout".length },
  ]
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value={value} marks={marks} />
    </HubScope>,
    async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      assert.ok(field.classList.contains("text-transparent"), "the typed words sit under the mirror")
      assert.ok(field.classList.contains("caret-foreground"), "the caret stays visible")
      const mirror = find('[data-slot="composer-marks"]')
      assert.equal(mirror?.getAttribute("aria-hidden"), "true", "the mirror is not read twice")
      assert.equal(mirror?.textContent, value, "the mirror holds every typed word")
      const picks = [...mirror!.querySelectorAll("[data-pick]")]
      assert.deepEqual(
        picks.map((one) => one.textContent),
        ["/plan", "@Scout"],
        "only the matched token is marked",
      )
      for (const one of picks)
        assert.ok(one.classList.contains("text-(--hub-fg)"), "and wears the bot's accent")
    },
  )
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="just words" />
    </HubScope>,
    async () => {
      const field = find("form textarea") as HTMLTextAreaElement
      assert.equal(find('[data-slot="composer-marks"]'), null, "plain words need no mirror")
      assert.ok(!field.classList.contains("text-transparent"), "and keep the field's own text")
    },
  )
})

test("the mirror opens at the field's scroll when its marks arrive late", async () => {
  function LateMarks() {
    const [marked, setMarked] = useState(false)
    return (
      <div>
        <button type="button" id="mark" onClick={() => setMarked(true)}>
          mark
        </button>
        <Composer
          botName="Hermes"
          value={"line\n".repeat(12)}
          marks={marked ? [{ start: 0, end: 4 }] : []}
        />
      </div>
    )
  }
  await mount(<LateMarks />, async () => {
    const field = find("form textarea") as HTMLTextAreaElement
    field.scrollTop = 60
    field.dispatchEvent(new Event("scroll", { bubbles: true }))
    await settle()
    assert.equal(find('[data-slot="composer-marks"]'), null)
    await click(find("#mark"))
    const mirror = find('[data-slot="composer-marks"]') as HTMLElement | null
    assert.ok(mirror, "the mirror mounts once marks arrive")
    assert.equal(mirror?.scrollTop, 60, "and starts where the field is scrolled to")
  })
})

test("a switched bot's skills replace the ones read for the first bot", async () => {
  const realFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.endsWith("/skills")) {
      calls += 1
      const name = calls === 1 ? "alpha" : "beta"
      return new Response(
        JSON.stringify({ data: [{ name, description: "done", enabled: true }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )
    }
    return new Response(JSON.stringify({}), { status: 200 })
  }) as typeof fetch
  function Probe() {
    const [botId, setBotId] = useState("p1")
    const [text, setText] = useState("/")
    const { skillNames } = usePicks(botId, { server: "https://h.invalid", key: "k" }, pickToken(text))
    const marks = pickMarks(text, skillNames, [])
    return (
      <div>
        <button type="button" id="switch" onClick={() => setBotId("p2")}>
          switch
        </button>
        <button type="button" id="type" onClick={() => setText("/beta now")}>
          type
        </button>
        <span id="names">{skillNames.join(",")}</span>
        <span id="marks">{JSON.stringify(marks)}</span>
      </div>
    )
  }
  try {
    await mount(<Probe />, async () => {
      await settle()
      assert.equal(find("#names")?.textContent, "alpha")
      await click(find("#switch"))
      await settle()
      assert.equal(find("#names")?.textContent, "beta", "the new bot's skills replace the old")
      assert.equal(calls, 2, "the new bot's skills are read once")
      await click(find("#type"))
      await settle()
      assert.match(find("#marks")?.textContent ?? "", /"start":0,"end":5/)
      assert.match(find("#marks")?.textContent ?? "", /"kind":"skill"/)
    })
  } finally {
    globalThis.fetch = realFetch
  }
})

test("the empty field keeps one line when its placeholder wraps", async () => {
  const wasScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight")
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === "TEXTAREA" && (this as HTMLTextAreaElement).value === "" ? 48 : 24
    },
  })
  try {
    await mount(
      <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
        <Composer botName="Hermes" value="" />
      </HubScope>,
      async () => {
        const field = find("form textarea") as HTMLTextAreaElement
        assert.notEqual(field.style.height, "48px", "the empty field keeps its one line")
      },
    )
  } finally {
    if (wasScroll) Object.defineProperty(HTMLElement.prototype, "scrollHeight", wasScroll)
    else delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight
  }
})

test("Send stands in the row before there is anything to send, and does nothing until there is", async () => {
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="" />
    </HubScope>,
    async () => {
      const send = find('[aria-label="Send"]') as HTMLButtonElement
      assert.ok(send, "the empty box still shows Send, so the control never appears from nowhere")
      assert.equal(send.disabled, true, "and it takes no press while the box is empty")
      assert.ok(
        !send.className.includes("bg-(--hub)"),
        "it is not the bot's colour until there is something to send",
      )
    },
  )
  await mount(
    <HubScope bot={BOTS[0]} className="flex w-[390px] flex-col gap-4">
      <Composer botName="Hermes" value="hello" />
    </HubScope>,
    async () => {
      const send = find('[aria-label="Send"]') as HTMLButtonElement
      assert.equal(send.disabled, false, "typed words hand it the press")
      assert.ok(send.className.includes("bg-(--hub)"), "and the bot's colour")
    },
  )
})
