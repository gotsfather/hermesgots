/**
 * A project's tasks, "A tap away": one story per moment, the screen started at that moment, filling the
 * canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as its
 * moment in `docs/specs/project-tasks.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectTasksScreen } from "./project-tasks-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project tasks/3 A tap away",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Options: Story = {
  name: "Project options",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="options" />
    </Screen>
  ),
}

export const Lane: Story = {
  name: "What a lane checks",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="lane" />
    </Screen>
  ),
}

export const Sources: Story = {
  name: "Where tasks come from",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="sources" />
    </Screen>
  ),
}

export const GitHub: Story = {
  name: "From GitHub",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="github" />
    </Screen>
  ),
}

export const GitHubSlow: Story = {
  name: "GitHub can’t reach your host",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="github-slow" />
    </Screen>
  ),
}

export const Linear: Story = {
  name: "From Linear",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="linear" />
    </Screen>
  ),
}

export const Merging: Story = {
  name: "Who merges",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="merging" />
    </Screen>
  ),
}

export const AutoMerge: Story = {
  name: "GitHub merges for you",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="auto-merge" />
    </Screen>
  ),
}

export const SprintSet: Story = {
  name: "How sprints run",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="sprint-set" />
    </Screen>
  ),
}
