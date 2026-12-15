/**
 * Detail board: Meetings. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { MeetingsScreen } from "./meetings-screen"
import { MEETINGS, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Meetings",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={MEETINGS} />,
}

export const Home: Story = {
  name: "Meetings",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "home")}>
      <MeetingsScreen start="home" />
    </Screen>
  ),
}

export const Meeting: Story = {
  name: "One meeting",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "meeting")}>
      <MeetingsScreen start="meeting" />
    </Screen>
  ),
}

export const Recording: Story = {
  name: "Recording",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "recording")}>
      <MeetingsScreen start="recording" />
    </Screen>
  ),
}

export const Ask: Story = {
  name: "Ask about it",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "ask")}>
      <MeetingsScreen start="ask" />
    </Screen>
  ),
}

export const Working: Story = {
  name: "Transcribing",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "working")}>
      <MeetingsScreen start="working" />
    </Screen>
  ),
}

export const Failed: Story = {
  name: "It stopped",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "failed")}>
      <MeetingsScreen start="failed" />
    </Screen>
  ),
}

export const Topic: Story = {
  name: "One topic",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "topic")}>
      <MeetingsScreen start="topic" />
    </Screen>
  ),
}

export const Transcript: Story = {
  name: "The transcript",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "transcript")}>
      <MeetingsScreen start="transcript" />
    </Screen>
  ),
}

export const Upload: Story = {
  name: "Upload",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "upload")}>
      <MeetingsScreen start="upload" />
    </Screen>
  ),
}

export const Ending: Story = {
  name: "Stop recording?",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "ending")}>
      <MeetingsScreen start="ending" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "No meetings yet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "empty")}>
      <MeetingsScreen start="empty" />
    </Screen>
  ),
}

export const Super: Story = {
  name: "Everyone’s meetings",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(MEETINGS, "super")}>
      <MeetingsScreen start="super" />
    </Screen>
  ),
}
