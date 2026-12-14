/**
 * The app's Projects: with no project on the device, and with its host away.
 */
import type { Meta } from "@storybook/react-vite"

import { screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Projects", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

export const Empty: Story = screen("/projects", {})
export const HostAway: Story = screen("/projects", { host: "away" })
