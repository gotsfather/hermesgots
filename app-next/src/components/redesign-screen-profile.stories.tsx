/**
 * Bot profile: one story per moment, the live screen started at that moment, filling the canvas
 * and laid out for the width the Viewport toolbar sets. Each story is named and tagged as its
 * moment in `docs/specs/profile.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProfileScreen } from "./profile-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Bot profile",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Top: Story = {
  name: "The top",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProfileScreen start="top" />
    </Screen>
  ),
}

export const Picture: Story = {
  name: "Its picture",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProfileScreen start="picture" />
    </Screen>
  ),
}

export const Rename: Story = {
  name: "Rename",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="rename" />
    </Screen>
  ),
}

export const Outdated: Story = {
  name: "When something’s off",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="outdated" />
    </Screen>
  ),
}

export const Middle: Story = {
  name: "Skills, voice and keys",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="middle" />
    </Screen>
  ),
}

export const Bottom: Story = {
  name: "Notifications and the rest",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProfileScreen start="bottom" />
    </Screen>
  ),
}

export const Advanced: Story = {
  name: "Advanced settings",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="advanced" />
    </Screen>
  ),
}

export const Delete: Story = {
  name: "Delete, asked once",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="delete" />
    </Screen>
  ),
}

export const Upcoming: Story = {
  name: "Upcoming",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProfileScreen start="upcoming" />
    </Screen>
  ),
}

export const Browser: Story = {
  name: "Browser",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProfileScreen start="browser" />
    </Screen>
  ),
}

export const Nobrowser: Story = {
  name: "No browser on this host",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="nobrowser" />
    </Screen>
  ),
}

export const File: Story = {
  name: "One of its files",
  tags: ["works-today"],
  render: () => (
    <Screen>
      <ProfileScreen start="file" />
    </Screen>
  ),
}
