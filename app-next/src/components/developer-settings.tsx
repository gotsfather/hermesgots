/**
 * Settings › Developer: this device's app-side feature flags. Its Dictation group holds the Smart
 * Cleanup switch (ADR 0279), its Composer group holds the Model selector switch (ADR 0299), its
 * External agents group holds the OpenAI & Anthropic agents switch (ADR 0298), its Browser group
 * holds the Kimi WebBridge switch (ADR 0306), and its Widgets group holds Draw on this device and,
 * where Android keeps one, the log of what it drew (ADR 0315).
 */
import {
  BotIcon,
  CableIcon,
  CpuIcon,
  HistoryIcon,
  LayoutGridIcon,
  SparklesIcon,
} from "lucide-react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import {
  composerModelPickerShown,
  kimiWebBridgeShown,
  openaiAnthropicAgentsShown,
  phoneWidgetsShown,
  smartCleanupShown,
} from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
  onComposerModelPicker,
  onOpenaiAnthropicAgents,
  onKimiWebBridge,
  onPhoneWidgets,
  refreshes,
  onCopyRefreshes,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
  onComposerModelPicker: (on: boolean) => void
  onOpenaiAnthropicAgents: (on: boolean) => void
  onKimiWebBridge: (on: boolean) => void
  onPhoneWidgets: (on: boolean) => void
  /** What the log holds, in words; absent where there is no launcher to draw for. */
  refreshes?: string
  onCopyRefreshes?: () => void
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
      <SettingsSection title="Widgets">
        <SettingsRow
          icon={LayoutGridIcon}
          title="Draw on this device"
          checked={phoneWidgetsShown(settings)}
          onCheckedChange={onPhoneWidgets}
        />
        {phoneWidgetsShown(settings) && refreshes !== undefined && (
          <SettingsRow
            icon={HistoryIcon}
            title="Copy refresh log"
            value={refreshes}
            onClick={onCopyRefreshes}
          />
        )}
      </SettingsSection>
    </>
  )
}
