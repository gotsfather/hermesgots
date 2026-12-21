import type { Meta, StoryObj } from "@storybook/react-vite"
import { PlacesNavigationScreen } from "./places-navigation-screen"
import { SCREEN_PARAMETERS, Screen } from "./screen-story"

const meta = {
  title: "Redesign/Screens/Places navigation",
  parameters: SCREEN_PARAMETERS,
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

// Approved responsive combination is the primary proposal. The earlier options remain for comparison.
export const Selected: Story = {
  name: "Selected · Navigation",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="phone" />
    </Screen>
  ),
}
export const SelectedMore: Story = {
  name: "Selected · More",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="more" />
    </Screen>
  ),
}
export const SelectedEdit: Story = {
  name: "Selected · Edit",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="edit" />
    </Screen>
  ),
}

export const Phone: Story = {
  name: "A · Four shortcuts and More",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="phone" variant="sheet" />
    </Screen>
  ),
}
export const More: Story = {
  name: "A · Compact sheet",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="more" variant="sheet" />
    </Screen>
  ),
}
export const Edit: Story = {
  name: "A · Compact sheet (edit)",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="edit" variant="sheet" />
    </Screen>
  ),
}
export const Coding: Story = {
  name: "Coding bot",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="coding" />
    </Screen>
  ),
}
export const Research: Story = {
  name: "Research bot",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="research" />
    </Screen>
  ),
}
export const Work: Story = {
  name: "Work bot",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="work" />
    </Screen>
  ),
}
export const Sidebar: Story = {
  name: "Compact sidebar",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="sidebar" />
    </Screen>
  ),
}
export const Rail: Story = {
  name: "Compact tablet rail",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="rail" />
    </Screen>
  ),
}

export const SidebarMore: Story = {
  name: "Sidebar More pop-up",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="sidebar-more" />
    </Screen>
  ),
}
export const RailMore: Story = {
  name: "Tablet More pop-up",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="rail-more" />
    </Screen>
  ),
}

// Two review-only alternatives. The baseline stories remain unchanged.
export const Launcher: Story = {
  name: "B · Icon launcher",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="more" variant="launcher" />
    </Screen>
  ),
}
export const LauncherEdit: Story = {
  name: "B · Icon launcher (edit)",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="edit" variant="launcher" />
    </Screen>
  ),
}
export const ExpandedDock: Story = {
  name: "C · Expanded dock",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="more" variant="dock" />
    </Screen>
  ),
}
export const ExpandedDockEdit: Story = {
  name: "C · Expanded dock (edit)",
  tags: ["new-in-the-app"],
  render: () => (
    <Screen>
      <PlacesNavigationScreen start="edit" variant="dock" />
    </Screen>
  ),
}
