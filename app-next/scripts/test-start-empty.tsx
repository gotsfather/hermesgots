/**
 * The empty start of a new session: the bot's coin and its line, and under the line a new code
 * session's repository pills, chosen or switched off by a tap.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { act } from "react"

import type { Bot } from "@/components/bots"
import { RepoList, StartEmpty } from "@/components/start-empty"
import { DAY_PARTS, dayPartGreetings } from "@/lib/start-greeting"
import { mount } from "./component-kit"

const bot = {
  id: "p1",
  name: "Hermes",
  host: "hermes.invalid",
  face: { hue: 140, tone: 0, glyph: 0, lobes: 5, phase: 0.2 },
  presence: "online",
} as unknown as Bot

const repo = (name: string) => ({ name, path: `/w/${name}` })

test("a chosen repository is a muted pill with a mark and an off one is dashed", async () => {
  await mount(
    <RepoList repos={[repo("hermesgots"), repo("website")]} selected={["/w/hermesgots"]} onToggle={() => {}} />,
    async () => {
      const list = document.querySelector('ul[aria-label="Repositories"]')
      assert.ok(list, "the list names itself Repositories")
      const rows = [...document.querySelectorAll('ul[aria-label="Repositories"] > li')]
      assert.equal(rows.length, 2, "one pill a repository")
      const [on, off] = rows
      assert.match(on.getAttribute("class") ?? "", /\bbg-muted\b/, "a chosen row keeps the muted pill")
      assert.match(on.textContent ?? "", /hermesgots/)
      assert.ok(on.querySelector("svg"), "the row wears its repository mark")
      assert.equal(on.querySelector("button")?.getAttribute("aria-pressed"), "true")
      assert.match(
        off.getAttribute("class") ?? "",
        /\bborder-dashed\b/,
        "a switched-off row takes the dashed outline",
      )
      assert.doesNotMatch(off.getAttribute("class") ?? "", /\bbg-muted\b/)
      assert.equal(off.querySelector("button")?.getAttribute("aria-pressed"), "false")
    },
  )
})

test("tapping a repository pill asks to switch that folder path", async () => {
  const tapped: string[] = []
  await mount(
    <RepoList
      repos={[repo("hermesgots"), repo("website")]}
      selected={["/w/hermesgots", "/w/website"]}
      onToggle={(path) => tapped.push(path)}
    />,
    async () => {
      const off = document.querySelectorAll('ul[aria-label="Repositories"] button')[1]
      await act(async () => {
        off?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      })
      assert.deepEqual(tapped, ["/w/website"], "the pill names its own folder path")
    },
  )
})

test("the start empty state draws the bot's coin and its line, and no list where there are no repositories", async () => {
  await mount(<StartEmpty bot={bot} />, async () => {
    assert.ok(document.querySelector("[data-start-coin]"), "the coin is marked for the header morph")
    const said = document.querySelector("h1")?.textContent ?? ""
    assert.ok(
      DAY_PARTS.some((part) => dayPartGreetings(part).includes(said)),
      "the greeting greets from one of the day's variations",
    )
    assert.match(
      document.querySelector("h1")?.nextElementSibling?.textContent ?? "",
      /Ask me to look into something/,
      "the bot's line sits under the greeting",
    )
    assert.equal(document.querySelector('ul[aria-label="Repositories"]'), null, "nothing under the text")
    assert.equal(
      [...document.querySelectorAll("button")].length,
      0,
      "the empty start offers no suggestion buttons",
    )
  })
})

test("a code start draws its repositories under the line", async () => {
  await mount(
    <StartEmpty bot={bot} repos={[repo("hermesgots")]} selected={["/w/hermesgots"]} onToggle={() => {}} />,
    async () => {
      const list = document.querySelector('ul[aria-label="Repositories"]')
      assert.ok(list, "the repositories stand under the line")
      assert.match(list?.textContent ?? "", /hermesgots/)
    },
  )
})

test("repositories are listed A to Z and wrap into centred rows while more fit", async () => {
  await mount(
    <RepoList
      repos={[repo("website"), repo("hermesgots"), repo("docs")]}
      selected={[]}
      onToggle={() => {}}
    />,
    async () => {
      const list = document.querySelector('ul[aria-label="Repositories"]')
      assert.ok(list, "the list names itself Repositories")
      assert.deepEqual(
        [...(list?.querySelectorAll(":scope > li") ?? [])].map((row) => row.textContent?.trim()),
        ["docs", "hermesgots", "website"],
        "pills sort by name whatever order the host lists the folders in",
      )
      const classes = list?.getAttribute("class") ?? ""
      assert.match(classes, /\bflex-wrap\b/, "pills wrap while more fit")
      assert.match(classes, /\bjustify-center\b/, "rows stay centred")
      assert.doesNotMatch(classes, /\bflex-col\b/, "they are not stacked in one column")
    },
  )
})
