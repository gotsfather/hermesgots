/**
 * Settings › Developer: this device's app-side feature flags. Its Dictation group holds the Smart
 * Cleanup switch (ADR 0279), its Composer group holds the Model selector switch (ADR 0299), its
 * External agents group holds the OpenAI & Anthropic agents switch (ADR 0298), and its Browser group
 * holds the Kimi WebBridge switch (ADR 0306).
 */
import { BotIcon, CableIcon, CpuIcon, SparklesIcon } from "lucide-react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import {
  composerModelPickerShown,
  kimiWebBridgeShown,
  openaiAnthropicAgentsShown,
  smartCleanupShown,
} from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
  onComposerModelPicker,
  onOpenaiAnthropicAgents,
  onKimiWebBridge,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
  onComposerModelPicker: (on: boolean) => void
  onOpenaiAnthropicAgents: (on: boolean) => void
  onKimiWebBridge: (on: boolean) => void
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
      <SettingsSection title="Browser">
        <SettingsRow
          icon={CableIcon}
          title="Kimi WebBridge"
          checked={kimiWebBridgeShown(settings)}
          onCheckedChange={onKimiWebBridge}
        />
      </SettingsSection>
    </>
  )
}
