/**
 * Settings › Developer: this device's app-side feature flags. Its Dictation group holds the Smart
 * Cleanup switch (ADR 0279), its Composer group holds the Model selector switch (ADR 0299), and
 * its External agents group holds the OpenAI & Anthropic agents switch (ADR 0298).
 */
import { BotIcon, CpuIcon, SparklesIcon } from "lucide-react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import {
  composerModelPickerShown,
  openaiAnthropicAgentsShown,
  smartCleanupShown,
} from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
  onComposerModelPicker,
  onOpenaiAnthropicAgents,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
  onComposerModelPicker: (on: boolean) => void
  onOpenaiAnthropicAgents: (on: boolean) => void
}) {
  return (
    <>
      <SettingsSection title="Dictation">
        <SettingsRow
          icon={SparklesIcon}
          title="Smart Cleanup"
          checked={smartCleanupShown(settings)}
          onCheckedChange={onSmartCleanup}
        />
      </SettingsSection>
      <SettingsSection title="Composer">
        <SettingsRow
          icon={CpuIcon}
          title="Model selector"
          checked={composerModelPickerShown(settings)}
          onCheckedChange={onComposerModelPicker}
        />
      </SettingsSection>
      <SettingsSection title="External agents">
        <SettingsRow
          icon={BotIcon}
          title="OpenAI & Anthropic agents"
          checked={openaiAnthropicAgentsShown(settings)}
          onCheckedChange={onOpenaiAnthropicAgents}
        />
      </SettingsSection>
    </>
  )
}
