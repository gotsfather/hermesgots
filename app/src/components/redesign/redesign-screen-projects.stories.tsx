/**
 * Detail board: Projects. One story per frame on the board, each the live screen started at that
 * frame's moment on that frame's device, under the frame's name, its fact tag and the board's note.
 * The Spec story is the board's own measures and rules.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ProjectsScreen, type ProjectsStart } from "./projects-screen"
import { PROJECTS, frameOf } from "./details"
import { Framed, SpecCards, type Device } from "./device-frame"

const at = (start: ProjectsStart, device: Device) => frameOf(PROJECTS, start, device)

const meta = {
  title: "Redesign/Screens/Projects",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Spec: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold">{PROJECTS.title}</h1>
        <p className="mt-1 text-sm text-pretty text-muted-foreground">{PROJECTS.intro}</p>
      </div>
      <SpecCards specs={PROJECTS.specs} />
    </div>
  ),
}

export const HomePhone: Story = {
  name: "Projects · phone",
  render: () => (
    <Framed frame={at("home", "phone")}>
      <ProjectsScreen start="home" device="phone" />
    </Framed>
  ),
}

export const ProjectPhone: Story = {
  name: "One project · phone",
  render: () => (
    <Framed frame={at("project", "phone")}>
      <ProjectsScreen start="project" device="phone" />
    </Framed>
  ),
}

export const TodoPhone: Story = {
  name: "Just the To do lane · phone",
  render: () => (
    <Framed frame={at("todo", "phone")}>
      <ProjectsScreen start="todo" device="phone" />
    </Framed>
  ),
}

export const NewPhone: Story = {
  name: "New project · phone",
  render: () => (
    <Framed frame={at("new", "phone")}>
      <ProjectsScreen start="new" device="phone" />
    </Framed>
  ),
}

export const HomeDesktop: Story = {
  name: "Projects · desktop",
  render: () => (
    <Framed frame={at("home", "desktop")}>
      <ProjectsScreen start="home" device="desktop" />
    </Framed>
  ),
}

export const ProjectDesktop: Story = {
  name: "The board · desktop",
  render: () => (
    <Framed frame={at("project", "desktop")}>
      <ProjectsScreen start="project" device="desktop" />
    </Framed>
  ),
}

export const MergedDesktop: Story = {
  name: "Merge from the board · desktop",
  render: () => (
    <Framed frame={at("merged", "desktop")}>
      <ProjectsScreen start="merged" device="desktop" />
    </Framed>
  ),
}

export const StartedDesktop: Story = {
  name: "Start from To do · desktop",
  render: () => (
    <Framed frame={at("started", "desktop")}>
      <ProjectsScreen start="started" device="desktop" />
    </Framed>
  ),
}

export const ProjectTablet: Story = {
  name: "The board on the rail · tablet",
  render: () => (
    <Framed frame={at("project", "tablet")}>
      <ProjectsScreen start="project" device="tablet" />
    </Framed>
  ),
}

export const FilesTablet: Story = {
  name: "All files · tablet",
  render: () => (
    <Framed frame={at("files", "tablet")}>
      <ProjectsScreen start="files" device="tablet" />
    </Framed>
  ),
}

export const NewDesktop: Story = {
  name: "New project · desktop",
  render: () => (
    <Framed frame={at("new", "desktop")}>
      <ProjectsScreen start="new" device="desktop" />
    </Framed>
  ),
}

export const CloningDesktop: Story = {
  name: "While it clones · desktop",
  render: () => (
    <Framed frame={at("cloning", "desktop")}>
      <ProjectsScreen start="cloning" device="desktop" />
    </Framed>
  ),
}

export const MenuDesktop: Story = {
  name: "The … menu · desktop",
  render: () => (
    <Framed frame={at("menu", "desktop")}>
      <ProjectsScreen start="menu" device="desktop" />
    </Framed>
  ),
}

export const UsageDesktop: Story = {
  name: "Usage · desktop",
  render: () => (
    <Framed frame={at("usage", "desktop")}>
      <ProjectsScreen start="usage" device="desktop" />
    </Framed>
  ),
}

export const EmptyDesktop: Story = {
  name: "No projects yet · desktop",
  render: () => (
    <Framed frame={at("empty", "desktop")}>
      <ProjectsScreen start="empty" device="desktop" />
    </Framed>
  ),
}

export const SuperDesktop: Story = {
  name: "A super agent · desktop",
  render: () => (
    <Framed frame={at("super", "desktop")}>
      <ProjectsScreen start="super" device="desktop" />
    </Framed>
  ),
}
