/**
 * The pieces of the Routines board: a routine that keeps failing, the hero for what runs next, a row
 * in each of the home's lists, and a fact on a routine's page.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { FailCard, NextHero, RoutineFact, RoutineRow } from "./routine-parts"
import { ROUTINES, runsLine, runsOf, stripOf } from "./routines-data"
import { DeviceProvider } from "./responsive"

const meta = {
  title: "Redesign/Molecules/Routine parts",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const by = (id: string) => ROUTINES.find((r) => r.id === id) ?? ROUTINES[0]

export const Failing: Story = {
  name: "Failing card",
  render: () => {
    const r = by("backup")
    return (
      <div className="w-[480px]">
        <FailCard
          name={r.name}
          sched={r.words}
          why="Failed 3 times in a row"
          error={r.error}
          strip={stripOf(runsOf(r), 12)}
          stripLabel="Last 12 runs: 9 succeeded, 3 failed"
          acts={[{ t: "Ask Hermes to fix it", dark: true }, { t: "Run again" }, { t: "Pause" }]}
        />
      </div>
    )
  },
}

export const Next: Story = {
  name: "Next up",
  render: () => {
    const r = by("fares")
    const runs = runsOf(r)
    return (
      <div className="flex w-[900px] flex-col gap-6">
        {(["desktop", "phone"] as const).map((d) => (
          <div key={d} className={d === "phone" ? "w-[358px]" : undefined}>
            <DeviceProvider device={d}>
              <NextHero
                name={r.name}
                day="Today"
                clock="09:00"
                soon="in 12 minutes"
                sched={r.words}
                saidWhen="What it said today at 03:00"
                said={r.said}
                line={runsLine(runs)}
                strip={stripOf(runs, 24)}
                acts={[{ t: "Run now", dark: true }, { t: "Skip this run" }]}
              />
            </DeviceProvider>
          </div>
        ))}
      </div>
    )
  },
}

export const Rows: Story = {
  name: "List rows",
  render: () => (
    <div className="flex w-[640px] flex-col divide-y divide-border">
      <RoutineRow
        spin
        day="Setting up"
        name="Sum up my unread mail"
        sub="Hermes is setting it up in a chat"
      />
      <RoutineRow spin day="Running" name="Sort new research papers" sub="Every hour" />
      <RoutineRow
        clock="18:30"
        day="Today"
        name="Sum up the day’s mail"
        sub="Weekdays at 18:30"
        strip={stripOf(runsOf(by("mail")), 8)}
      />
      <RoutineRow
        clock="16:00"
        day="Friday"
        name="Check app dependencies"
        sub="Scout · Fridays at 16:00"
        who="scout"
      />
      <RoutineRow
        day="Paused"
        name="Gym reminder"
        sub="Weekdays at 18:00"
        faded
        acts={[{ t: "Resume" }]}
      />
    </div>
  ),
}

export const Facts: Story = {
  name: "Facts",
  render: () => (
    <div className="flex w-[360px] flex-col divide-y divide-border">
      <RoutineFact name="When" value="Every 6 hours" note="By Hermes’s host clock" />
      <RoutineFact
        name="Where the answer lands"
        value="Hermes’s chats"
        note="Each run adds a chat to Hermes’s list"
      />
      <RoutineFact name="Skills it may use" value="2 of Hermes’s skills" />
    </div>
  ),
}
