/**
 * Detail board: Bot profile. One story per frame on the board, each the live screen started at that
 * frame's moment, under the frame's name, its fact tag and the board's note. The Spec story is the
 * board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProfileScreen } from "./profile-screen"
import { PROFILE, frameOf } from "./details"
import { Framed, SpecCards } from "./device-frame"
import type { ProfileStart } from "./profile-screen"

const at = (start: ProfileStart) => frameOf(PROFILE, start)

const meta = {
  title: "Redesign/Screens/Bot profile",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{PROFILE.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{PROFILE.intro}</p>
      </div>
      <SpecCards specs={PROFILE.specs} />
    </div>
  ),
}

export const Top: Story = {
  name: "The top",
  render: () => (
    <Framed frame={at("top")}>
      <ProfileScreen start="top" />
    </Framed>
  ),
}

export const Picture: Story = {
  name: "Its picture",
  render: () => (
    <Framed frame={at("picture")}>
      <ProfileScreen start="picture" />
    </Framed>
  ),
}

export const Rename: Story = {
  name: "Rename",
  render: () => (
    <Framed frame={at("rename")}>
      <ProfileScreen start="rename" />
    </Framed>
  ),
}

export const Outdated: Story = {
  name: "When something’s off",
  render: () => (
    <Framed frame={at("outdated")}>
      <ProfileScreen start="outdated" />
    </Framed>
  ),
}

export const Middle: Story = {
  name: "Skills, voice and keys",
  render: () => (
    <Framed frame={at("middle")}>
      <ProfileScreen start="middle" />
    </Framed>
  ),
}

export const Bottom: Story = {
  name: "Notifications and the rest",
  render: () => (
    <Framed frame={at("bottom")}>
      <ProfileScreen start="bottom" />
    </Framed>
  ),
}

export const Advanced: Story = {
  name: "Advanced settings",
  render: () => (
    <Framed frame={at("advanced")}>
      <ProfileScreen start="advanced" />
    </Framed>
  ),
}

export const Delete: Story = {
  name: "Delete, asked once",
  render: () => (
    <Framed frame={at("delete")}>
      <ProfileScreen start="delete" />
    </Framed>
  ),
}

export const Upcoming: Story = {
  name: "Upcoming",
  render: () => (
    <Framed frame={at("upcoming")}>
      <ProfileScreen start="upcoming" />
    </Framed>
  ),
}

export const Browser: Story = {
  name: "Browser",
  render: () => (
    <Framed frame={at("browser")}>
      <ProfileScreen start="browser" />
    </Framed>
  ),
}

export const Nobrowser: Story = {
  name: "No browser on this host",
  render: () => (
    <Framed frame={at("nobrowser")}>
      <ProfileScreen start="nobrowser" />
    </Framed>
  ),
}

export const File: Story = {
  name: "One of its files",
  render: () => (
    <Framed frame={at("file")}>
      <ProfileScreen start="file" />
    </Framed>
  ),
}
