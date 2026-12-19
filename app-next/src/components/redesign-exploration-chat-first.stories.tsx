/**
 * Interactive UX exploration stories:
 * - Shelf promoted into the 5 bottom places (dropping the standalone Threads screen).
 * - Main Chat at the center with `/thread` launch cards and calm replies (tap a message to reveal
 *   and inspect tool activity in a sheet/panel).
 * - Sidebar/drawer `+ New` control starting both side threads and code sessions.
 * - Contrast between Simple Chat (abstracted tool calls) and Code Sessions (detailed workbench).
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ChatFirstPrototype } from "./chat-first-prototype"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Chat-first UX",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const MainChat: Story = {
  name: "Main chat at the center",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="main" />
    </Screen>
  ),
}

export const SidebarNew: Story = {
  name: "Sidebar: new thread or code session",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="sidebar-new" />
    </Screen>
  ),
}

export const ActivityInspector: Story = {
  name: "Simple chat: tap message to inspect activity",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="inspector" />
    </Screen>
  ),
}

export const CodeSession: Story = {
  name: "Code session: detailed workbench",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="code-session" />
    </Screen>
  ),
}
