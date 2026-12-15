/**
 * Detail board: Threads. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ThreadsScreen } from "./threads-screen"
import { THREADS, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Threads",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={THREADS} />,
}

export const Today: Story = {
  name: "Today",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(THREADS, "today")}>
      <ThreadsScreen start="today" />
    </Screen>
  ),
}

export const All: Story = {
  name: "All",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(THREADS, "all")}>
      <ThreadsScreen start="all" />
    </Screen>
  ),
}

export const Archived: Story = {
  name: "Archived",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(THREADS, "archived")}>
      <ThreadsScreen start="archived" />
    </Screen>
  ),
}

export const Search: Story = {
  name: "Search",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(THREADS, "search")}>
      <ThreadsScreen start="search" />
    </Screen>
  ),
}

export const Select: Story = {
  name: "Hold to select",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(THREADS, "select")}>
      <ThreadsScreen start="select" />
    </Screen>
  ),
}

export const Menu: Story = {
  name: "One thread’s options",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(THREADS, "menu")}>
      <ThreadsScreen start="menu" />
    </Screen>
  ),
}

export const Pinfull: Story = {
  name: "Five pins at most",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(THREADS, "pinfull")}>
      <ThreadsScreen start="pinfull" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "No threads yet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(THREADS, "empty")}>
      <ThreadsScreen start="empty" />
    </Screen>
  ),
}

export const Waiting: Story = {
  name: "Waiting on you",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(THREADS, "waiting")}>
      <ThreadsScreen start="waiting" />
    </Screen>
  ),
}

export const Resolved: Story = {
  name: "Resolved",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(THREADS, "resolved")}>
      <ThreadsScreen start="resolved" />
    </Screen>
  ),
}

export const Readonly: Story = {
  name: "Read-only",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(THREADS, "readonly")}>
      <ThreadsScreen start="readonly" />
    </Screen>
  ),
}

export const Sending: Story = {
  name: "Start one from the list",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(THREADS, "sending")}>
      <ThreadsScreen start="sending" />
    </Screen>
  ),
}
