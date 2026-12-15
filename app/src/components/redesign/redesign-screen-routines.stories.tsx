/**
 * Detail board: Routines. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { RoutinesScreen } from "./routines-screen"
import { ROUTINES, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Routines",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={ROUTINES} />,
}

export const Home: Story = {
  name: "Routines",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "home")}>
      <RoutinesScreen start="home" />
    </Screen>
  ),
}

export const Failing: Story = {
  name: "A failing routine",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "failing")}>
      <RoutinesScreen start="failing" />
    </Screen>
  ),
}

export const Run: Story = {
  name: "One run",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "run")}>
      <RoutinesScreen start="run" />
    </Screen>
  ),
}

export const New: Story = {
  name: "Set it up yourself",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "new")}>
      <RoutinesScreen start="new" />
    </Screen>
  ),
}

export const Routine: Story = {
  name: "One routine",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "routine")}>
      <RoutinesScreen start="routine" />
    </Screen>
  ),
}

export const Running: Story = {
  name: "Running now",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "running")}>
      <RoutinesScreen start="running" />
    </Screen>
  ),
}

export const Edit: Story = {
  name: "Edit",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "edit")}>
      <RoutinesScreen start="edit" />
    </Screen>
  ),
}

export const Started: Story = {
  name: "Ask in plain words",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "started")}>
      <RoutinesScreen start="started" />
    </Screen>
  ),
}

export const Delete: Story = {
  name: "Delete",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "delete")}>
      <RoutinesScreen start="delete" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "No routines yet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "empty")}>
      <RoutinesScreen start="empty" />
    </Screen>
  ),
}

export const Super: Story = {
  name: "Everyone’s routines",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(ROUTINES, "super")}>
      <RoutinesScreen start="super" />
    </Screen>
  ),
}
