import type { Meta, StoryObj } from "@storybook/react-vite"

import { UnreadDot } from "@/components/unread-dot"

/**
 * The two states of the app's unread marker: glowing, which is what a row that has news to report
 * wears, and flat, where the halo is turned off. Both are drawn on the sidebar's own surface, the
 * place the mark was first used.
 */
const meta = {
  title: "Components/UnreadDot",
  component: UnreadDot,
  argTypes: { glow: { control: "boolean" } },
  args: { glow: true },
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
