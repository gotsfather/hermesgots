/**
 * Settings › Developer: this device's app-side feature flags. Its Dictation group holds the Smart
 * Cleanup switch (ADR 0279), and its Composer group holds the Model selector switch (ADR 0298).
 */
import { CpuIcon, SparklesIcon } from "lucide-react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { composerModelPickerShown, smartCleanupShown } from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
  onComposerModelPicker,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
  onComposerModelPicker: (on: boolean) => void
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
    </>
  )
}
