/**
 * Settings › Appearance, drawn on its own: the three mode cards and the two theme cards, in the
 * current theme and mode. Storybook's Theme and Mode toolbars set both.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { ThemeProvider } from "next-themes"

import { AppearanceSettings } from "./appearance-settings"

const meta = {
  title: "Redesign/Molecules/Appearance",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        storageKey="gots-next:story-appearance"
        scriptProps={{ type: "application/json" }}
      >
        <div className="w-[390px] max-w-full">
          <Story />
        </div>
      </ThemeProvider>
    ),
  ],
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Picker: Story = {
  render: () => <AppearanceSettings />,
}

/** The wide page's measure: Settings stands at 640 px on a tablet or desktop. */
export const Wide: Story = {
  render: () => (
    <div className="w-[640px] max-w-full">
      <AppearanceSettings />
    </div>
  ),
}
