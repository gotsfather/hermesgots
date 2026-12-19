/**
 * Interactive UX exploration stories:
 * - Shelf promoted into the 5 bottom places (dropping the standalone Threads tab).
 * - Main Chat at the center with `/thread` launch cards and calm replies (tap a message to reveal
 *   and inspect tool activity in a sheet/panel).
 * - Streamlined sidebar/drawer: Today only, no search bar on phone, `All threads` opens its own
 *   full page, and `+ New chat` + Settings sit together at the bottom in place of the account row.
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

export const WorkingPill: Story = {
  name: "Main chat: ongoing action pill on bot coin",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="working" />
    </Screen>
  ),
}

export const SidebarNew: Story = {
  name: "Sidebar: Today only, New chat + Settings at foot",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="sidebar-new" />
    </Screen>
  ),
}

export const AllThreadsPage: Story = {
  name: "All threads: dedicated history page",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ChatFirstPrototype start="all-threads" />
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
