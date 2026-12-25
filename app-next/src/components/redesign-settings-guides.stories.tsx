import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { GuidesCard } from "./settings-guides"

const meta = {
  title: "Redesign/Molecules/Settings guides",
  component: GuidesCard,
  args: { onHostStt: fn() },
  decorators: [
    (Story) => (
      <main className="mx-auto w-full max-w-[600px] p-4">
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof GuidesCard>
export default meta
type Story = StoryObj<typeof meta>
export const Available: Story = {}
export const NoLinkedBot: Story = {
  args: { disabled: true, description: "Link a bot to use this guide" },
}
