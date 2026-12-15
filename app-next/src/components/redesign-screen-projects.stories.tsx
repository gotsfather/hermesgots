/**
 * Detail board: Projects. One story per moment on the board: the live screen started at that moment,
 * filling the canvas and laid out for the width the Viewport toolbar sets. Each story's name is the
 * moment's name and its tag says how true it is today; the Notes toolbar button shows the board's notes
 * over the screen. The Spec story lists every moment with its notes, then the board's spec cards.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectsScreen } from "./projects-screen"
import { PROJECTS, momentOf } from "./details"
import { BoardSpec, SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Projects",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  parameters: { layout: "padded", screen: false },
  render: () => <BoardSpec detail={PROJECTS} />,
}

export const Home: Story = {
  name: "Projects",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "home")}>
      <ProjectsScreen start="home" />
    </Screen>
  ),
}

export const Project: Story = {
  name: "One project",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "project")}>
      <ProjectsScreen start="project" />
    </Screen>
  ),
}

export const Todo: Story = {
  name: "Just the To do lane",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "todo")}>
      <ProjectsScreen start="todo" />
    </Screen>
  ),
}

export const New: Story = {
  name: "New project",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "new")}>
      <ProjectsScreen start="new" />
    </Screen>
  ),
}

export const Merged: Story = {
  name: "Merge from the board",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "merged")}>
      <ProjectsScreen start="merged" />
    </Screen>
  ),
}

export const Started: Story = {
  name: "Start from To do",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "started")}>
      <ProjectsScreen start="started" />
    </Screen>
  ),
}

export const Files: Story = {
  name: "All files",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "files")}>
      <ProjectsScreen start="files" />
    </Screen>
  ),
}

export const Cloning: Story = {
  name: "While it clones",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "cloning")}>
      <ProjectsScreen start="cloning" />
    </Screen>
  ),
}

export const Menu: Story = {
  name: "The … menu",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "menu")}>
      <ProjectsScreen start="menu" />
    </Screen>
  ),
}

export const Usage: Story = {
  name: "Usage",
  tags: ["works-today"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "usage")}>
      <ProjectsScreen start="usage" />
    </Screen>
  ),
}

export const Empty: Story = {
  name: "No projects yet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "empty")}>
      <ProjectsScreen start="empty" />
    </Screen>
  ),
}

export const Super: Story = {
  name: "A super agent",
  tags: ["future"],
  render: () => (
    <Screen moment={momentOf(PROJECTS, "super")}>
      <ProjectsScreen start="super" />
    </Screen>
  ),
}
