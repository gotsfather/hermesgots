import type { Meta, StoryObj } from "@storybook/react-vite"
import { ArchiveIcon, PinIcon, Trash2Icon } from "lucide-react"

import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"
import { BottomSheet, MessageActions, PlusSheet, SheetRow } from "./sheets"

const meta = {
  title: "Redesign/Molecules/Sheets",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <HubScope
        bot={BOTS[0]}
        className="relative h-[600px] w-[390px] overflow-hidden rounded-3xl bg-background ring-1 ring-border"
      >
        <Story />
      </HubScope>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** Camera, photos and files, then skills and pointing at a session or a bot. */
export const Plus: Story = { render: () => <PlusSheet botName="Hermes" /> }
/** Copy and Read aloud work today; Make it a thread is new. */
export const HoldAMessage: Story = {
  render: () => <MessageActions quote="Two can come on Thursday morning." />,
}
export const RowMenu: Story = {
  render: () => (
    <BottomSheet label="Car insurance renewal">
      <SheetRow icon={PinIcon} title="Pin" />
      <SheetRow icon={ArchiveIcon} title="Archive" />
      <SheetRow icon={Trash2Icon} title="Delete" danger />
    </BottomSheet>
  ),
}
