/**
 * Settings › Developer: this device's app-side feature flags. Its Dictation group holds the Smart
 * Cleanup switch (ADR 0279), and its External agents group holds the OpenAI & Anthropic agents
 * switch (ADR 0298).
 */
import { BotIcon, SparklesIcon } from "lucide-react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { openaiAnthropicAgentsShown, smartCleanupShown } from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
  onOpenaiAnthropicAgents,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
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
