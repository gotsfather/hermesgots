/**
 * Detail board: Chat. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ChatScreen } from "./chat-screen"
import { CHAT, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Chat",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={CHAT} />,
}

export const Empty: Story = {
  name: "First open",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CHAT, "empty")}>
      <ChatScreen start="empty" />
    </Screen>
  ),
}

export const Talk: Story = {
  name: "Coming back",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CHAT, "talk")}>
      <ChatScreen start="talk" />
    </Screen>
  ),
}

export const Working: Story = {
  name: "Working",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CHAT, "working")}>
      <ChatScreen start="working" />
    </Screen>
  ),
}

export const Steps: Story = {
  name: "Tap for the steps",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen moment={momentOf(CHAT, "steps")}>
      <ChatScreen start="steps" />
    </Screen>
  ),
}

export const Approval: Story = {
  name: "Asking for an OK",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CHAT, "approval")}>
      <ChatScreen start="approval" />
    </Screen>
  ),
}

export const Question: Story = {
  name: "Asking a question",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CHAT, "question")}>
      <ChatScreen start="question" />
    </Screen>
  ),
}

export const Busytype: Story = {
  name: "Talking while it works",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CHAT, "busytype")}>
      <ChatScreen start="busytype" />
    </Screen>
  ),
}

export const Plus: Story = {
  name: "The + button",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CHAT, "plus")}>
      <ChatScreen start="plus" />
    </Screen>
  ),
}

export const Failed: Story = {
  name: "Didn’t send",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CHAT, "failed")}>
      <ChatScreen start="failed" />
    </Screen>
  ),
}

export const Offline: Story = {
  name: "Bot offline",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(CHAT, "offline")}>
      <ChatScreen start="offline" />
    </Screen>
  ),
}

export const Actions: Story = {
  name: "Hold a message",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(CHAT, "actions")}>
      <ChatScreen start="actions" />
    </Screen>
  ),
}

export const Super: Story = {
  name: "The super agent",
  tags: ["future"],
  render: () => (
    <Screen moment={momentOf(CHAT, "super")}>
      <ChatScreen start="super" />
    </Screen>
  ),
}
