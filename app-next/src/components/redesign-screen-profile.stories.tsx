/**
 * Detail board: Bot profile. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProfileScreen } from "./profile-screen"
import { PROFILE, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Bot profile",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={PROFILE} />,
}

export const Top: Story = {
  name: "The top",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "top")}>
      <ProfileScreen start="top" />
    </Screen>
  ),
}

export const Picture: Story = {
  name: "Its picture",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "picture")}>
      <ProfileScreen start="picture" />
    </Screen>
  ),
}

export const Rename: Story = {
  name: "Rename",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "rename")}>
      <ProfileScreen start="rename" />
    </Screen>
  ),
}

export const Outdated: Story = {
  name: "When something’s off",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "outdated")}>
      <ProfileScreen start="outdated" />
    </Screen>
  ),
}

export const Middle: Story = {
  name: "Skills, voice and keys",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "middle")}>
      <ProfileScreen start="middle" />
    </Screen>
  ),
}

export const Bottom: Story = {
  name: "Notifications and the rest",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "bottom")}>
      <ProfileScreen start="bottom" />
    </Screen>
  ),
}

export const Advanced: Story = {
  name: "Advanced settings",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "advanced")}>
      <ProfileScreen start="advanced" />
    </Screen>
  ),
}

export const Delete: Story = {
  name: "Delete, asked once",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "delete")}>
      <ProfileScreen start="delete" />
    </Screen>
  ),
}

export const Upcoming: Story = {
  name: "Upcoming",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "upcoming")}>
      <ProfileScreen start="upcoming" />
    </Screen>
  ),
}

export const Browser: Story = {
  name: "Browser",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "browser")}>
      <ProfileScreen start="browser" />
    </Screen>
  ),
}

export const Nobrowser: Story = {
  name: "No browser on this host",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "nobrowser")}>
      <ProfileScreen start="nobrowser" />
    </Screen>
  ),
}

export const File: Story = {
  name: "One of its files",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROFILE, "file")}>
      <ProfileScreen start="file" />
    </Screen>
  ),
}
