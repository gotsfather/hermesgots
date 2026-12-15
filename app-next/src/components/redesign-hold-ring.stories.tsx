import type { Meta, StoryObj } from "@storybook/react-vite"

import { BOTS } from "./bots"
import { CoinFace } from "./coin-face"
import { HoldRing } from "./hold-ring"
import { HubScope } from "./hub-scope"

const meta = {
  title: "Redesign/Atoms/Hold ring",
  parameters: { layout: "padded" },
  component: HoldRing,
  args: { holding: true },
  decorators: [
    (Story) => (
      <HubScope
        bot={BOTS[0]}
        className="relative inline-flex size-[60px] items-center justify-center"
      >
        <CoinFace coin={BOTS[0]} size={56} label="Hermes" />
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta<typeof HoldRing>

export default meta
type Story = StoryObj<typeof meta>

/** The ring fills round the face in 450 ms; let go before it closes and it was a tap. */
export const Holding: Story = {}
export const AtRest: Story = { args: { holding: false } }
