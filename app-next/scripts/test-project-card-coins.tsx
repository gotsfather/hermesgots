/** Shared card faces, timestamp protection and accessible names are part of the actual gallery. */
import assert from "node:assert/strict"
import test from "node:test"

import { BOTS } from "@/components/bots"
import { ProjectCard } from "@/components/project-parts"
import { PROJECTS_ON_HOST } from "@/components/projects-data"

import { click, find, mount } from "./component-kit"

const project = {
  ...PROJECTS_ON_HOST.gots,
  agents: BOTS.slice(0, 5).map((bot) => bot.name),
}
const bots = BOTS.slice(0, 5)
const group = () => find("[data-project-agent-coins]")
const card = () => find("[data-project-card]")!

test("shared project coins at the bottom preserve the whole roster, timestamp and card action", async () => {
  let opened = false
  await mount(
    <ProjectCard
      project={project}
      agentBots={bots}
      onOpen={() => {
        opened = true
      }}
    />,
    async () => {
      assert.match(card().className, /h-\[176px\]/)
      assert.match(card().getAttribute("aria-label") ?? "", /Hermes, Scout, Courier, Tutor, Ledger/)
      assert.equal(group()?.getAttribute("title"), project.agents.join(", "))
      assert.match(group()?.textContent ?? "", /\+3/)
      assert.equal(group()?.getAttribute("aria-hidden"), "true")
      assert.ok(group()?.closest("[data-project-footer]"))
      assert.equal(find("[data-project-age]")?.textContent, "· 6m ago")
      assert.ok(find("[data-project-age]")?.classList.contains("shrink-0"))
      assert.ok(find("[data-project-latest]")?.classList.contains("truncate"))
      const desc = card().getAttribute("aria-describedby")
      assert.equal(document.getElementById(desc!)?.textContent, `${project.last} · 6 minutes ago`)
      await click(card())
      assert.equal(opened, true)
    },
  )
})

test("a clone keeps Cancel separate and the coin roster stays in its footer", async () => {
  let cancelled = false
  await mount(
    <ProjectCard
      project={project}
      agentBots={bots}
      cloning={{ part: 25, words: "Cloning 1 of 2 repositories" }}
      onCancel={() => {
        cancelled = true
      }}
    />,
    async () => {
      assert.ok(group()?.closest("[data-project-footer]"))
      await click(find('button[aria-label="Stop making Gots app"]')!)
      assert.equal(cancelled, true)
    },
  )
})

test("unpaired agents count in a badge instead of wearing invented faces", async () => {
  await mount(<ProjectCard project={project} agentBots={bots.slice(0, 1)} />, async () => {
    assert.equal(group()?.children.length, 2)
    assert.match(group()?.textContent ?? "", /\+4/)
    assert.equal(group()?.getAttribute("title"), project.agents.join(", "))
  })
  await mount(<ProjectCard project={project} />, async () => {
    assert.equal(group()?.children.length, 1)
    assert.equal(group()?.textContent, "5")
    assert.equal(group()?.getAttribute("title"), project.agents.join(", "))
  })
})

test("a solo project never draws a sharing roster", async () => {
  await mount(
    <ProjectCard project={{ ...project, agents: ["Hermes"] }} agentBots={bots.slice(0, 1)} />,
    async () => {
      assert.equal(group(), null)
      assert.equal(card().getAttribute("aria-label"), "Gots app: needs you")
    },
  )
})
