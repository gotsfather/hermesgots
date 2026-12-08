import type { Meta, StoryObj } from "@storybook/react-vite"

import { UnreadDot } from "@/components/unread-dot"

/**
 * The app's marker in the two states and the two inks it is drawn in: glowing, which is what a row
 * that has something to report wears, and flat, where the halo is turned off — in the news blue for
 * news a reader has not caught up with, and in the destructive red for a row whose mark is a failure
 * (the Routines row). All of them are drawn on the sidebar's own surface, the place the mark was
 * first used.
 */
const meta = {
  title: "Components/UnreadDot",
  component: UnreadDot,
  argTypes: {
    glow: { control: "boolean" },
    tone: { control: "inline-radio", options: ["info", "destructive"] },
  },
  args: { glow: true, tone: "info" },
  decorators: [
    (Story) => (
      <div className="flex items-center gap-3 rounded-2xl bg-sidebar px-3 py-2 text-sm text-sidebar-foreground">
        <span className="min-w-0 flex-1">A feature with news</span>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UnreadDot>

export default meta
type Story = StoryObj<typeof meta>

export const Glowing: Story = {}

export const NotGlowing: Story = { args: { glow: false } }

/** The Routines row's mark: a routine failing, in the ink a failure wears. */
export const Failing: Story = { args: { tone: "destructive" } }
