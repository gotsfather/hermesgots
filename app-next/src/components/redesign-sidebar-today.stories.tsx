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

/** Places keep only what Today can't say; idle and done fold into one row. */
export const LineupProposed: Story = {}

export const LineupProposedUnfolded: Story = { args: { unfolded: true } }

/** Hover or focus a row that needs you: Snooze and Done beside it. */
export const LineupRowActions: Story = { args: { actionsOn: "porto" } }

export const LineupSnoozeMenu: Story = {
  args: { snoozing: "porto" },
  tags: ["needs-plugin-work"],
}

/** Snoozed to 15:30: the row leaves Needs you for Later, with Undo. */
export const LineupSnoozed: Story = {
  args: { snoozed: [{ id: "porto", to: "hour" }] },
  tags: ["needs-plugin-work"],
}

export const SpotlightNow: Story = { args: { layout: "spotlight", version: "now" } }
export const SpotlightProposed: Story = { args: { layout: "spotlight" } }

export const PhoneNow: Story = { args: { frame: "phone", version: "now" } }
export const PhoneProposed: Story = { args: { frame: "phone" } }

/** A row swiped right: Snooze and Done under it. */
export const PhoneSwiped: Story = { args: { frame: "phone", actionsOn: "porto" } }

export const PhoneSnoozeSheet: Story = {
  args: { frame: "phone", actionsOn: "porto", snoozing: "porto" },
  tags: ["needs-plugin-work"],
}
