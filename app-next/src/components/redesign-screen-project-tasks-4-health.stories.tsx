/**
 * A project's tasks, "Health": one story per moment, the screen started at that moment, filling the
 * canvas and laid out for the width the Viewport toolbar sets. Each story is named and tagged as its
 * moment in `docs/specs/project-tasks.md`, which holds what the moment shows; the tests hold the two
 * together.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectTasksScreen } from "./project-tasks-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Project tasks/4 Health",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Grade: Story = {
  name: "How good the work is",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="health" />
    </Screen>
  ),
}

export const Fix: Story = {
  name: "A fix, opened",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="fix" />
    </Screen>
  ),
}

export const Checkup: Story = {
  name: "A checkup running",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="checkup" />
    </Screen>
  ),
}

export const Early: Story = {
  name: "Too early to grade",
  tags: ["needs-plugin-work"],
  render: () => (
    <Screen>
      <ProjectTasksScreen start="early" />
    </Screen>
  ),
}
