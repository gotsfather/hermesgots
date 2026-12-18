/**
 * Settings › Developer: this device's app-side feature flags. Its first group is Dictation, with
 * the Smart Cleanup switch (ADR 0279) that shows and runs the local Smart model.
 */
import { SparklesIcon } from "lucide-react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { smartCleanupShown } from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
}) {
  return (
    <SettingsSection title="Dictation">
      <SettingsRow
        icon={SparklesIcon}
        title="Smart Cleanup"
        checked={smartCleanupShown(settings)}
        onCheckedChange={onSmartCleanup}
      />
    </SettingsSection>
  )
}
