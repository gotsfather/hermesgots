/** Settings › Developer, on its own: its Dictation and Composer groups with their switches off and on. */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { DeveloperSettings } from "./developer-settings"

const meta = {
  title: "Redesign/Molecules/Developer",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const noop = () => undefined

export const Off: Story = {
  render: () => (
    <div className="mx-auto w-[390px] max-w-full">
      <DeveloperSettings
        settings={{ developer: true }}
        onSmartCleanup={noop}
        onComposerModelPicker={noop}
      />
    </div>
  ),
}

export const On: Story = {
  render: () => (
    <div className="mx-auto w-[390px] max-w-full">
      <DeveloperSettings
        settings={{ developer: true, smartCleanup: true, composerModelPicker: true }}
        onSmartCleanup={noop}
        onComposerModelPicker={noop}
      />
    </div>
  ),
}

export const ComposerOnly: Story = {
  render: () => (
    <div className="mx-auto w-[390px] max-w-full">
      <DeveloperSettings
        settings={{ developer: true, composerModelPicker: true }}
        onSmartCleanup={noop}
        onComposerModelPicker={noop}
      />
    </div>
  ),
}

/** The wide page's measure: Settings stands at 600 px on a tablet or desktop. */
export const Wide: Story = {
  render: () => (
    <div className="mx-auto w-[600px] max-w-full">
      <DeveloperSettings
        settings={{ developer: true, smartCleanup: true, composerModelPicker: true }}
        onSmartCleanup={noop}
        onComposerModelPicker={noop}
      />
    </div>
  ),
}
