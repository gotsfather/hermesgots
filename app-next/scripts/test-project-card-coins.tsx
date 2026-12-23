/** The gallery coin proposals use the very same card as the live named-roster treatment. */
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

for (const placement of ["bottom", "top"] as const) {
  test(`shared project coins at ${placement} preserve the whole roster and card action`, async () => {
    let opened = false
    await mount(
      <ProjectCard
        project={project}
        agentCoinPreview={{ placement, bots }}
        onOpen={() => {
          opened = true
        }}
      />,
      async () => {
        assert.match(card().className, /h-\[176px\]/)
        assert.match(
          card().getAttribute("aria-label") ?? "",
          /Hermes, Scout, Courier, Tutor, Ledger/,
        )
        assert.equal(group()?.getAttribute("title"), project.agents.join(", "))
        assert.match(group()?.textContent ?? "", /\+3/)
        assert.equal(group()?.getAttribute("aria-hidden"), "true")
        assert.equal(!!group()?.closest("[data-project-footer]"), placement === "bottom")
        const desc = card().getAttribute("aria-describedby")
        assert.equal(document.getElementById(desc!)?.textContent, project.last)
        await click(card())
        assert.equal(opened, true)
      },
    )
  })
}

test("a clone keeps Cancel clear, and the coin roster belongs in its footer", async () => {
  let cancelled = false
  await mount(
    <ProjectCard
      project={project}
      agentCoinPreview={{ placement: "top", bots }}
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

test("live project cards and a proposal lacking the exact roster keep showing names", async () => {
  for (const preview of [undefined, { placement: "bottom", bots: bots.slice(1) } as const]) {
    await mount(<ProjectCard project={project} agentCoinPreview={preview} />, async () => {
      assert.equal(group(), null)
      assert.ok(card().textContent?.includes(project.agents.join(", ")))
    })
  }
})
