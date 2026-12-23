import type { Meta, StoryObj } from "@storybook/react-vite"
import { ContinuousTalkPreview } from "./continuous-talk-preview"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Continuous Talk",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Listening: Story = {
  name: "Listening",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="listening" />
    </Screen>
  ),
}
export const Speaking: Story = {
  name: "Speaking with captions",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="speaking" />
    </Screen>
  ),
}
export const Compact: Story = {
  name: "Minimized call",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="compact" />
    </Screen>
  ),
}
export const Transcript: Story = {
  name: "Transcript",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="transcript" />
    </Screen>
  ),
}
export const Activity: Story = {
  name: "Background work",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="activity" />
    </Screen>
  ),
}
export const Needs: Story = {
  name: "Needs you",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="needs" />
    </Screen>
  ),
}
export const Muted: Story = {
  name: "Microphone muted",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="muted" />
    </Screen>
  ),
}
export const Reconnecting: Story = {
  name: "Reconnecting",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="reconnecting" />
    </Screen>
  ),
}
export const Ended: Story = {
  name: "Call ended",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="ended" />
    </Screen>
  ),
}

export const Floating: Story = {
  name: "Floating on a phone",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ContinuousTalkPreview start="floating" />
    </Screen>
  ),
}
