/**
 * The pieces of the Projects board: a project's card on the home (needing you, quiet, cloning, worn
 * by a super agent), a card in each lane of one project's board, a lane, and the To do switch.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { BOTS, type Bot } from "./bots"
import {
  LaneCard,
  LaneColumn,
  LaneSwitch,
  MadeTile,
  NewProjectCard,
  ProjectCard,
  RepoChip,
} from "./project-parts"
import { GOTS_BOARD, LANES, PROJECTS_ON_HOST } from "./projects-data"

const meta = {
  title: "Redesign/Molecules/Project parts",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Cards: Story = {
  name: "Project cards",
  render: () => (
    <div className="mx-auto grid w-full max-w-[960px] grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      <ProjectCard project={PROJECTS_ON_HOST.gots} pinned />
      <ProjectCard
        project={{
          ...PROJECTS_ON_HOST.gots,
          id: "shared-home",
          name: "Shared home",
          goal: "",
          agents: ["Hermes", "Scout"],
        }}
      />
      <ProjectCard project={PROJECTS_ON_HOST.homelab} />
      <ProjectCard project={PROJECTS_ON_HOST.recipes} />
      <ProjectCard
        project={{
          ...PROJECTS_ON_HOST.recipes,
          id: "empty",
          name: "New notes",
          goal: "",
          last: "",
        }}
      />
      <ProjectCard
        project={{
          ...PROJECTS_ON_HOST.recipes,
          id: "garden",
          name: "Smart garden",
          repos: [],
          last: "",
        }}
        cloning={{ part: 25, words: "Cloning 1 of 2 repositories" }}
      />
      <ProjectCard project={PROJECTS_ON_HOST.parcels} face />
      <ProjectCard project={PROJECTS_ON_HOST.oldblog} />
      <NewProjectCard />
    </div>
  ),
}

/** Same cases in both proposals, using the real card and the same 176px gallery slots. */
function CoinPlacement({ placement }: { placement: "top" | "bottom" }) {
  const [opened, setOpened] = useState("")
  const roster = (bots: readonly Bot[]) => ({
    agents: bots.map((bot) => bot.name),
  })
  const coins = (bots: readonly Bot[]) => ({ placement, bots })
  const pair = BOTS.slice(0, 2)
  const trio = BOTS.slice(0, 3)
  const team = [BOTS[0], BOTS[1], BOTS[2], BOTS[3], BOTS[4]]
  return (
    <div className="mx-auto w-full max-w-[960px]">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <ProjectCard
          project={{ ...PROJECTS_ON_HOST.gots, ...roster(pair) }}
          agentCoinPreview={coins(pair)}
          pinned
          onOpen={() => setOpened("Gots app")}
        />
        <ProjectCard
          project={{
            ...PROJECTS_ON_HOST.homelab,
            ...roster(trio),
            id: "shared-home",
            name: "Shared home",
            goal: "",
          }}
          agentCoinPreview={coins(trio)}
          onOpen={() => setOpened("Shared home")}
        />
        <ProjectCard
          project={{ ...PROJECTS_ON_HOST.recipes, ...roster(team) }}
          agentCoinPreview={coins(team)}
          onOpen={() => setOpened("Family recipes")}
        />
        <ProjectCard project={PROJECTS_ON_HOST.homelab} onOpen={() => setOpened("Homelab")} />
        <ProjectCard
          project={{
            ...PROJECTS_ON_HOST.recipes,
            id: "empty",
            name: "New notes",
            goal: "",
            last: "",
          }}
          onOpen={() => setOpened("New notes")}
        />
        <ProjectCard
          project={{
            ...PROJECTS_ON_HOST.recipes,
            ...roster(pair),
            id: "garden",
            name: "Smart garden",
            repos: [],
            last: "",
          }}
          agentCoinPreview={coins(pair)}
          cloning={{ part: 25, words: "Cloning 1 of 2 repositories" }}
          onOpen={() => setOpened("Smart garden")}
          onCancel={() => setOpened("Cancel Smart garden")}
        />
        <ProjectCard project={PROJECTS_ON_HOST.parcels} face onOpen={() => setOpened("Parcels")} />
        <ProjectCard
          project={{ ...PROJECTS_ON_HOST.oldblog, ...roster(pair) }}
          agentCoinPreview={coins(pair)}
          onOpen={() => setOpened("Old blog")}
        />
        <NewProjectCard onClick={() => setOpened("New project")} />
      </div>
      <output aria-live="polite" className="sr-only">
        {opened}
      </output>
    </div>
  )
}

export const CoinsBottom: Story = {
  name: "Bot coins · bottom right",
  render: () => <CoinPlacement placement="bottom" />,
}

export const CoinsTop: Story = {
  name: "Bot coins · top right",
  render: () => <CoinPlacement placement="top" />,
}

/** One card per kind: waits on you, at work, from a meeting, from an issue, blocked, done. */
export const Lane: Story = {
  name: "Lane cards",
  render: () => (
    <div className="grid w-[960px] grid-cols-3 gap-3">
      <LaneCard card={GOTS_BOARD.needs[2]} />
      <LaneCard card={GOTS_BOARD.working[0]} />
      <LaneCard card={GOTS_BOARD.todo[0]} />
      <LaneCard card={GOTS_BOARD.todo[0]} ticked />
      <LaneCard card={GOTS_BOARD.todo[3]} />
      <LaneCard card={GOTS_BOARD.todo[5]} />
      <LaneCard card={GOTS_BOARD.done[0]} />
      <LaneCard card={GOTS_BOARD.needs[1]} face="scout" />
      <LaneCard card={GOTS_BOARD.needs[0]} bot={BOTS[0]} />
    </div>
  ),
}

function Todo() {
  const [on, setOn] = useState(false)
  const l = LANES[2]
  return (
    <div className="h-[560px] w-[300px]">
      <LaneColumn
        name={l.name}
        dot={l.dot}
        tone={l.tone}
        count={GOTS_BOARD.todo.length}
        scroll
        head={
          <LaneSwitch
            title="Auto-start issues"
            sub={on ? "On · up to 2 at once" : "Off · you start them"}
            on={on}
            onChange={setOn}
          />
        }
      >
        {GOTS_BOARD.todo.map((c) => (
          <LaneCard key={c.id} card={c} />
        ))}
      </LaneColumn>
    </div>
  )
}

export const Column: Story = { name: "To do lane", render: () => <Todo /> }

export const Empty: Story = {
  name: "An empty lane",
  render: () => (
    <div className="w-[300px]">
      <LaneColumn
        name={LANES[0].name}
        dot={LANES[0].dot}
        tone={LANES[0].tone}
        count={0}
        empty={LANES[0].empty}
      >
        {null}
      </LaneColumn>
    </div>
  ),
}

export const Bits: Story = {
  name: "Repository chip and file tile",
  render: () => (
    <div className="flex items-center gap-4">
      <RepoChip repo="gotsfather/hermesgots" branch="main" />
      <MadeTile name="roster-open.png" image />
      <MadeTile name="plan.md" image={false} />
    </div>
  ),
}
