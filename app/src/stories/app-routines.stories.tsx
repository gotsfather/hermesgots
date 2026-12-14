/**
 * The app's Routines: one bot's list of them.
 */
import type { Meta } from "@storybook/react-vite"

import { screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Routines", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

export const List: Story = screen("/b/bot-cubby/routines", {})
