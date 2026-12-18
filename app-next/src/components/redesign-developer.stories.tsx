/** Settings › Developer, on its own: its Dictation group with the Smart Cleanup switch off and on. */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { DeveloperSettings } from "./developer-settings"

const meta = {
  title: "Redesign/Molecules/Developer",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Off: Story = {
  render: () => (
    <div className="mx-auto w-[390px] max-w-full">
      <DeveloperSettings settings={{ developer: true }} onSmartCleanup={() => undefined} />
    </div>
  ),
}

export const On: Story = {
  render: () => (
    <div className="mx-auto w-[390px] max-w-full">
      <DeveloperSettings
        settings={{ developer: true, smartCleanup: true }}
        onSmartCleanup={() => undefined}
      />
    </div>
  ),
}

/** The wide page's measure: Settings stands at 600 px on a tablet or desktop. */
export const Wide: Story = {
  render: () => (
    <div className="mx-auto w-[600px] max-w-full">
      <DeveloperSettings
        settings={{ developer: true, smartCleanup: true }}
        onSmartCleanup={() => undefined}
      />
    </div>
  ),
}
