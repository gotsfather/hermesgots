/**
 * The scaffolding a screen's stories share: the app's own route table (`AppRoutes`) over a device
 * seeded in the browser's IndexedDB, at a phone's and a laptop's width. A story is one state of one
 * screen, and the Viewport toolbar changes the width.
 *
 * The screens themselves sit in `app-*.stories.tsx`, one file a feature, so the sidebar reads
 * `App/Home`, `App/Chat`, `App/Settings` rather than one list of every screen the app has.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { MemoryRouter } from "react-router"

import { AppRoutes } from "@/App"
import { onDevice, type Device, type DeviceChat } from "./device"

export interface ScreenArgs {
  route: string
}

export type ScreenStory = StoryObj<ScreenArgs>

export const PHONE = { viewport: { value: "mobile1", isRotated: false } }
export const LAPTOP = { viewport: { value: "desktop", isRotated: false } }

/** The conversations most screens are drawn over: one with a transcript, two without. */
export const chats: DeviceChat[] = [
  {
    id: "c1",
    bot: "bot-cubby",
    title: "Plan the migration",
    ago: 3,
    messages: [
      { role: "user", content: "Plan the migration in three checkpoints." },
      { role: "assistant", content: "Add the table, backfill it, then switch reads over." },
    ],
  },
  { id: "c2", bot: "bot-cubby", title: "Tidy the changelog", ago: 90 },
  { id: "c3", bot: "bot-cubby", title: "Why is the build red?", ago: 60 * 26 },
]

/** A story: an address the app routes to, and the device it is drawn over. */
export const screen = (route: string, device: Device, globals = PHONE): ScreenStory => ({
  args: { route },
  globals,
  loaders: [onDevice(device)],
})

/** What a feature's `meta` spreads, before its own title. */
export const screenMeta = {
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="flex h-dvh min-h-0 flex-col bg-background text-foreground">
        <Story />
      </div>
    ),
  ],
  render: (args: ScreenArgs) => (
    <MemoryRouter initialEntries={[args.route]}>
      <AppRoutes />
    </MemoryRouter>
  ),
} satisfies Meta<ScreenArgs>
