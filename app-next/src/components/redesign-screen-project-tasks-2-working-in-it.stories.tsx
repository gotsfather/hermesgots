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

export const Unowned: Story = {
  name: "Nobody’s on it yet",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="unowned" />
    </Screen>
  ),
}

export const Todo: Story = {
  name: "Next up",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="todo" />
    </Screen>
  ),
}

export const Task: Story = {
  name: "A task at work",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="task" />
    </Screen>
  ),
}

export const Checks: Story = {
  name: "What it still has to pass",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="checks" />
    </Screen>
  ),
}

export const Question: Story = {
  name: "It asks you something",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="question" />
    </Screen>
  ),
}

export const Failed: Story = {
  name: "A test failed",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="failed" />
    </Screen>
  ),
}

export const Ready: Story = {
  name: "Ready to merge",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="ready" />
    </Screen>
  ),
}

export const Talk: Story = {
  name: "A task’s chat, opened",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="talk" />
    </Screen>
  ),
}

export const Done: Story = {
  name: "A finished task",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="done" />
    </Screen>
  ),
}

export const DoneSeen: Story = {
  name: "A finished task, with pictures",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="done-seen" />
    </Screen>
  ),
}
