/**
 * A project's tasks, "A task, three ways": one story per moment, the screen started at that moment, filling the
 * canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as its
 * moment in `docs/specs/project-tasks.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectTasksScreen } from "./project-tasks-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project tasks/5 A task, three ways",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Beside: Story = {
  name: "The details beside it",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="beside" />
    </Screen>
  ),
}

export const Path: Story = {
  name: "The path it takes",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="path" />
    </Screen>
  ),
}

export const Result: Story = {
  name: "What was made",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="result" />
    </Screen>
  ),
}
