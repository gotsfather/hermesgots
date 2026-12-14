/**
 * The app's Settings: the menu as a phone and as a laptop draw it, a bot's own settings, the pages
 * the menu opens (Developer, Appearance), and the menu a device with the Developer switch off gets.
 */
import type { Meta } from "@storybook/react-vite"

import { LAPTOP, screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Settings", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

export const Settings: Story = screen("/settings", {})
export const SettingsLaptop: Story = screen("/settings", {}, LAPTOP)
export const WithoutDeveloper: Story = screen("/settings", { settings: { developer: false } })
export const BotSettings: Story = screen("/settings/bots/bot-cubby", {})
export const Developer: Story = screen("/settings/developer", {})
export const Appearance: Story = screen("/settings/appearance", {})
