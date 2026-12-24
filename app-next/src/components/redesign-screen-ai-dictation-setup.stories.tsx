import type { Meta, StoryObj } from "@storybook/react-vite"
import { Screen, SCREEN_PARAMETERS } from "./screen-story"
import { AIDictationSetupPreview } from "./ai-dictation-setup-preview"
const meta = {
  title: "Redesign/Screens/AI Dictation setup",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
export const Intro: Story = {
  name: "Welcome",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="intro" />
    </Screen>
  ),
}
export const Model: Story = {
  name: "Choose an on-device model",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="model" />
    </Screen>
  ),
}
export const Downloading: Story = {
  name: "Downloading model",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="downloading" />
    </Screen>
  ),
}
export const Downloaded: Story = {
  name: "Model ready",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="downloaded" />
    </Screen>
  ),
}
export const Practice: Story = {
  name: "Local practice",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="practice" />
    </Screen>
  ),
}
export const Heard: Story = {
  name: "Local transcript",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="heard" />
    </Screen>
  ),
}
export const Done: Story = {
  name: "Ready",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="done" />
    </Screen>
  ),
}
export const Failed: Story = {
  name: "Download failed",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <AIDictationSetupPreview start="failed" />
    </Screen>
  ),
}
