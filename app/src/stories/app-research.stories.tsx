/**
 * The app's Research: with no mission on the device.
 */
import type { Meta } from "@storybook/react-vite"

import { screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Research", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

export const Empty: Story = screen("/research", {})
