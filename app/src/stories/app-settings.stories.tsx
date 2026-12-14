/**
 * The app's Settings: the menu as a phone and as a laptop draw it, a bot's own settings, the pages
 * the menu opens (Developer, Appearance, a host's own page), and the menu a device with the Developer
 * switch off gets.
 */
import type { Meta } from "@storybook/react-vite"

import type { DeviceBot } from "./device"
import { LAPTOP, screen, screenMeta, type ScreenArgs, type ScreenStory } from "./screens"

const meta = { title: "App/Settings", ...screenMeta } satisfies Meta<ScreenArgs>

export default meta
type Story = ScreenStory

/** Two bots on one host, so the host has a page of its own to open. */
const hosted: DeviceBot[] = [
  {
    id: "bot-cubby",
    name: "Cubby",
    botId: "bubble",
    hostId: "mac-mini",
    baseUrl: "https://mac-mini.local:8642/v1",
  },
  {
    id: "bot-second",
    name: "Scout",
    botId: "pixel",
    hostId: "mac-mini",
    baseUrl: "https://mac-mini.local:8642/p/scout/v1",
  },
]

export const Settings: Story = screen("/settings", {})
export const SettingsLaptop: Story = screen("/settings", {}, LAPTOP)
export const WithoutDeveloper: Story = screen("/settings", { settings: { developer: false } })
export const BotSettings: Story = screen("/settings/bots/bot-cubby", {})
export const Developer: Story = screen("/settings/developer", {})
export const Appearance: Story = screen("/settings/appearance", {})
/** A host's own page: its bots, Sync now, and Delete host in the bar's `…` (ADR 0258, ADR 0259). */
export const Hosts: Story = screen("/settings/hosts/mac-mini", { bots: hosted })
