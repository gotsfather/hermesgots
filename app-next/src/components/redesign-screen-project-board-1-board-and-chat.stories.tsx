/**
 * A project's board, "Board and chat": one story per moment, the screen started at that moment, filling
 * the canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as
 * its moment in `docs/specs/project-board.md`, which holds what the moment shows; the tests hold the
 * two together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectBoardScreen } from "./project-board-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project board/1 Board and chat",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Home: Story = {
  name: "Every project is a board",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="home" />
    </Screen>
  ),
}

export const Github: Story = {
  name: "Filled from GitHub alone",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="github" />
    </Screen>
  ),
}

export const Board: Story = {
  name: "The board",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="board" />
    </Screen>
  ),
}

export const List: Story = {
  name: "The same tasks as a list",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="list" />
    </Screen>
  ),
}

export const People: Story = {
  name: "Who’s on what",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="people" />
    </Screen>
  ),
}

export const Task: Story = {
  name: "Work inside a task",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="task" />
    </Screen>
  ),
}

export const AllTasks: Story = {
  name: "Every project’s tasks",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="all-tasks" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "A new project",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="empty" />
    </Screen>
  ),
}

export const Paused: Story = {
  name: "Paused",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <ProjectBoardScreen start="paused" />
    </Screen>
  ),
}
