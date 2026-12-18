import type { Meta, StoryObj } from "@storybook/react-vite"

import { BOTS, THREE } from "./bots"
import { CoinFace } from "./coin-face"

const meta = {
  title: "Redesign/Atoms/Coin face",
  parameters: { layout: "padded" },
  component: CoinFace,
  args: { coin: BOTS[0], size: 56, label: "Hermes" },
} satisfies Meta<typeof CoinFace>

export default meta
type Story = StoryObj<typeof meta>

export const Idle: Story = {}
/** An arc runs round the face while the bot works; it holds still under reduced motion. */
export const Busy: Story = { args: { state: "busy" } }
/** A ring pulses while the bot waits on you. */
export const Waiting: Story = { args: { state: "waiting" } }
/** A red ring pulses when its last run failed. */
export const Failed: Story = { args: { state: "failed" } }
export const Offline: Story = { args: { state: "offline" } }
/** A super agent's face: its members in wedges. Future only. */
export const SuperAgent: Story = { args: { members: THREE, label: "Everyone" } }
export const EveryBot: Story = {
  render: () => (
    <div className="grid max-w-xl grid-cols-5 gap-4">
      {BOTS.map((b) => (
        <figure key={b.id} className="flex flex-col items-center gap-1">
          <CoinFace coin={b} size={48} label={b.name} />
          <figcaption className="text-xs text-muted-foreground">{b.name}</figcaption>
        </figure>
      ))}
    </div>
  ),
}
