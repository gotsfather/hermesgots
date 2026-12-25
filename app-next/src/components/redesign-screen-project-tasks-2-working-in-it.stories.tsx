/**
 * A project's tasks, "Working in it": one story per moment, the screen started at that moment, filling the
 * canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as its
 * moment in `docs/specs/project-tasks.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectTasksScreen } from "./project-tasks-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project tasks/2 Working in it",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Made: Story = {
  name: "You asked for something",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="made" />
    </Screen>
  ),
}

export const Chat: Story = {
  name: "The chat, opened",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="chat" />
    </Screen>
  ),
}

export const Closed: Story = {
  name: "The chat, closed",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="closed" />
    </Screen>
  ),
}

export const Task: Story = {
  name: "A task",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="task" />
    </Screen>
  ),
}

export const Checks: Story = {
  name: "Its checks, opened",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="checks" />
    </Screen>
  ),
}

export const Ready: Story = {
  name: "Waiting for your yes",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="ready" />
    </Screen>
  ),
}
