import type { Meta, StoryObj } from "@storybook/react-vite"

import { BOTS, THREE } from "./bots"
import { SidebarRosterBoard } from "./sidebar-roster"

const meta = {
  title: "Redesign/Molecules/Sidebar roster",
  component: SidebarRosterBoard,
  parameters: { layout: "fullscreen" },
  args: { frame: "sidebar", drop: "over", bots: THREE },
} satisfies Meta<typeof SidebarRosterBoard>

export default meta
type Story = StoryObj<typeof meta>

/** The card, shut: no status of its own, a badge for the bots that need you. */
export const Shut: Story = { args: { open: false } }

/** A. The card grows down into a panel over the places, the card at its top. */
export const OverThreeBots: Story = { name: "A. Over: three bots" }
export const OverTwentyBots: Story = { name: "A. Over: twenty bots", args: { bots: BOTS } }
export const OverSearch: Story = { name: "A. Over: search", args: { bots: BOTS, query: "lap" } }
export const OverOneBot: Story = { name: "A. Over: one bot", args: { bots: [BOTS[0]] } }

/** B. The bots open under the card, in the sidebar's flow, and push the places down. */
export const InlineThreeBots: Story = { name: "B. Inline: three bots", args: { drop: "inline" } }
export const InlineTwentyBots: Story = {
  name: "B. Inline: twenty bots",
  args: { drop: "inline", bots: BOTS },
}
export const InlineTwentyBotsMore: Story = {
  name: "B. Inline: twenty bots, Show more",
  args: { drop: "inline", bots: BOTS, more: true },
}

/** The collapsed rail: the same panel as A, grown from the coin over the rail and the chat. */
export const RailOver: Story = {
  name: "Rail A. Over: twenty bots",
  args: { frame: "rail", bots: BOTS },
}
/** The collapsed rail: a column of faces under the coin, names peeking beside them. */
export const RailCoins: Story = {
  name: "Rail C. Faces: three bots",
  args: { frame: "rail", drop: "coins", peek: "scout" },
}
export const RailCoinsTwenty: Story = {
  name: "Rail C. Faces: twenty bots",
  args: { frame: "rail", drop: "coins", bots: BOTS, peek: "chef" },
}

/** The phone's menu: Roster opens in the drawer, not on the main coin. */
export const PhoneOver: Story = {
  name: "Phone A. Over: twenty bots",
  args: { frame: "phone", bots: BOTS },
}
export const PhoneOverThree: Story = { name: "Phone A. Over: three bots", args: { frame: "phone" } }
export const PhoneInline: Story = {
  name: "Phone B. Inline: twenty bots",
  args: { frame: "phone", drop: "inline", bots: BOTS },
}
