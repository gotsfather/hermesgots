import type { Meta, StoryObj } from "@storybook/react-vite"

import { SidebarTodayBoard } from "./sidebar-today"

const meta = {
  title: "Redesign/Molecules/Sidebar today",
  component: SidebarTodayBoard,
  parameters: { layout: "fullscreen" },
  args: { frame: "sidebar", layout: "lineup", version: "proposed" },
  tags: ["new-in-the-app"],
} satisfies Meta<typeof SidebarTodayBoard>

export default meta
type Story = StoryObj<typeof meta>

/** Lineup's sidebar as it is: a wait shows on its place and again in Today. */
export const LineupNow: Story = { args: { version: "now" } }

/**
 * Places keep only what Today can't say; idle and done fold into one row. A wait wears the time its
 * prompt has left, if it has a limit. A command that timed out offers Ask again, and a question that
 * did says the bot went ahead.
 */
export const LineupProposed: Story = { tags: ["needs-plugin-work"] }

export const LineupProposedUnfolded: Story = { args: { unfolded: true } }

/** Hover or focus an idle row: Snooze and Done beside it. */
export const LineupRowActions: Story = { args: { unfolded: true, actionsOn: "shopping" } }

export const LineupSnoozeMenu: Story = {
  args: { unfolded: true, snoozing: "shopping" },
  tags: ["needs-plugin-work"],
}

/** Snoozed to 15:30: the row leaves the fold for Later, with Undo. */
export const LineupSnoozed: Story = {
  args: { snoozed: [{ id: "shopping", to: "hour" }] },
  tags: ["needs-plugin-work"],
}

export const SpotlightNow: Story = { args: { layout: "spotlight", version: "now" } }
export const SpotlightProposed: Story = { args: { layout: "spotlight" } }

export const PhoneNow: Story = { args: { frame: "phone", version: "now" } }
export const PhoneProposed: Story = { args: { frame: "phone" } }

/** A row swiped right: Snooze and Done under it. */
export const PhoneSwiped: Story = {
  args: { frame: "phone", unfolded: true, actionsOn: "shopping" },
}

export const PhoneSnoozeSheet: Story = {
  args: { frame: "phone", unfolded: true, actionsOn: "shopping", snoozing: "shopping" },
  tags: ["needs-plugin-work"],
}
