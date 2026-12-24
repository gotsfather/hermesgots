/** Settings › Developer, on its own: its Dictation (with a phone's Smart model row), Composer, External agents, Browser and Widgets groups with their switches off and on. */
import type { Meta, StoryObj } from "@storybook/react-vite"

import { DeveloperSettings, SmartEngineSheet } from "./developer-settings"
import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"

const meta = {
  title: "Redesign/Molecules/Developer",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const noop = () => undefined

export const Off: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[390px] max-w-full flex-col gap-6">
      <DeveloperSettings
        settings={{ developer: true }}
        onSmartCleanup={noop}
        onComposerModelPicker={noop}
        onOpenaiAnthropicAgents={noop}
        onKimiWebBridge={noop}
        onPhoneWidgets={noop}
        refreshes="14 of 15 drawn, last 14:05"
        onCopyRefreshes={noop}
      />
    </HubScope>
  ),
}

export const On: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[390px] max-w-full flex-col gap-6">
      <DeveloperSettings
        settings={{
          developer: true,
          smartCleanup: true,
          composerModelPicker: true,
          openaiAnthropicAgents: true,
          kimiWebBridge: true,
          phoneWidgets: true,
        }}
        onSmartCleanup={noop}
        smartEngines
        onSmartEngine={noop}
        onComposerModelPicker={noop}
        onOpenaiAnthropicAgents={noop}
        onKimiWebBridge={noop}
        onPhoneWidgets={noop}
        refreshes="14 of 15 drawn, last 14:05"
        onCopyRefreshes={noop}
      />
    </HubScope>
  ),
}

export const ComposerOnly: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[390px] max-w-full flex-col gap-6">
      <DeveloperSettings
        settings={{ developer: true, composerModelPicker: true }}
        onSmartCleanup={noop}
        onComposerModelPicker={noop}
        onOpenaiAnthropicAgents={noop}
        onKimiWebBridge={noop}
        onPhoneWidgets={noop}
        refreshes="14 of 15 drawn, last 14:05"
        onCopyRefreshes={noop}
      />
    </HubScope>
  ),
}

/** The Smart model row pressed: the sheet over the page, with the engine behind Smart checked. */
export const SmartModel: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[390px] max-w-full flex-col gap-6">
      <DeveloperSettings
        settings={{ developer: true, smartCleanup: true, smartEngine: "muesli" }}
        onSmartCleanup={noop}
        smartEngines
        onSmartEngine={noop}
        onComposerModelPicker={noop}
        onOpenaiAnthropicAgents={noop}
        onKimiWebBridge={noop}
        onPhoneWidgets={noop}
      />
      <SmartEngineSheet chosen="muesli" onPick={noop} onClose={noop} />
    </HubScope>
  ),
}

/** The wide page's measure: Settings stands at 600 px on a tablet or desktop. */
export const Wide: Story = {
  render: () => (
    <HubScope bot={BOTS[0]} className="mx-auto flex w-[600px] max-w-full flex-col gap-6">
      <DeveloperSettings
        settings={{
          developer: true,
          smartCleanup: true,
          composerModelPicker: true,
          openaiAnthropicAgents: true,
          kimiWebBridge: true,
          phoneWidgets: true,
        }}
        onSmartCleanup={noop}
        smartEngines
        onSmartEngine={noop}
        onComposerModelPicker={noop}
        onOpenaiAnthropicAgents={noop}
        onKimiWebBridge={noop}
        onPhoneWidgets={noop}
        refreshes="14 of 15 drawn, last 14:05"
        onCopyRefreshes={noop}
      />
    </HubScope>
  ),
}
