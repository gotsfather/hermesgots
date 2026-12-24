import type { Meta, StoryObj } from "@storybook/react-vite"
import { Screen, SCREEN_PARAMETERS } from "./screen-story"
import { SpeechSetupPreview } from "./speech-setup-preview"

const meta = {
  title: "Redesign/Screens/Speech-to-text setup",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Intro: Story = {
  name: "Welcome",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="intro" />
    </Screen>
  ),
}
export const Options: Story = {
  name: "Options and existing setup",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="choose" />
    </Screen>
  ),
}
export const Configured: Story = {
  name: "Configured provider",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="configure" />
    </Screen>
  ),
}
export const NewKey: Story = {
  name: "Provider needs a key",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="new-key" />
    </Screen>
  ),
}
export const Device: Story = {
  name: "On-device model",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="device" />
    </Screen>
  ),
}
export const Practice: Story = {
  name: "Practice with your bot",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="practice" />
    </Screen>
  ),
}
export const Heard: Story = {
  name: "Practice transcript",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="heard" />
    </Screen>
  ),
}
export const Done: Story = {
  name: "Ready",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="done" />
    </Screen>
  ),
}
export const Loading: Story = {
  name: "Checking options",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="loading" />
    </Screen>
  ),
}
export const Failed: Story = {
  name: "Options unavailable",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <SpeechSetupPreview start="failed" />
    </Screen>
  ),
}
