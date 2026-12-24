/**
 * Settings › Developer: this device's app-side feature flags. Its Dictation group holds the Smart
 * Cleanup switch (ADR 0279) and, on a phone with Smart Cleanup on, the Smart model row that picks
 * which model stands behind Smart (ADR 0317), its Composer group holds the Model selector switch
 * (ADR 0299), its External agents group holds the OpenAI & Anthropic agents switch (ADR 0298), its Browser group
 * holds the Kimi WebBridge switch (ADR 0306), and its Widgets group holds Draw on this device and,
 * where Android keeps one, the log of what it drew (ADR 0315).
 */
import {
  BotIcon,
  BrainIcon,
  CableIcon,
  CheckIcon,
  CpuIcon,
  HistoryIcon,
  LayoutGridIcon,
  SparklesIcon,
} from "lucide-react"
import { useState } from "react"

import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { BottomSheet } from "@/components/sheets"
import {
  composerModelPickerShown,
  kimiWebBridgeShown,
  openaiAnthropicAgentsShown,
  phoneWidgetsShown,
  smartCleanupShown,
} from "@/lib/developer-settings"
import type { DeviceSettings } from "@/lib/device-settings"
import { SMART_ENGINES, smartEngine, type SmartEngineId } from "@/lib/local-model"
import { cn } from "@/lib/utils"

export function DeveloperSettings({
  settings,
  onSmartCleanup,
  smartEngines = false,
  onSmartEngine,
  onComposerModelPicker,
  onOpenaiAnthropicAgents,
  onKimiWebBridge,
  onPhoneWidgets,
  refreshes,
  onCopyRefreshes,
}: {
  settings?: DeviceSettings
  onSmartCleanup: (on: boolean) => void
  /** Whether this device can switch the model behind Smart: a phone, where the engines live. */
  smartEngines?: boolean
  onSmartEngine?: (engine: SmartEngineId) => void
  onComposerModelPicker: (on: boolean) => void
  onOpenaiAnthropicAgents: (on: boolean) => void
  onKimiWebBridge: (on: boolean) => void
  onPhoneWidgets: (on: boolean) => void
  /** What the log holds, in words; absent where there is no launcher to draw for. */
  refreshes?: string
  onCopyRefreshes?: () => void
}) {
  const [picking, setPicking] = useState(false)
  const engine = smartEngine(settings?.smartEngine)
  return (
    <>
      <SettingsSection title="Dictation">
        <SettingsRow
          icon={SparklesIcon}
          title="Smart Cleanup"
          checked={smartCleanupShown(settings)}
          onCheckedChange={onSmartCleanup}
        />
        {smartEngines && smartCleanupShown(settings) && onSmartEngine && (
          <SettingsRow
            icon={BrainIcon}
            title="Smart model"
            value={engine.title}
            onClick={() => setPicking(true)}
          />
        )}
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
      {picking && onSmartEngine && (
        <SmartEngineSheet
          chosen={engine.id}
          onPick={(id) => {
            setPicking(false)
            if (id !== engine.id) onSmartEngine(id)
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  )
}

/** The models Smart can run; the one picked is downloaded from the Model sheet like any other. */
export function SmartEngineSheet({
  chosen,
  onPick,
  onClose,
}: {
  chosen: SmartEngineId
  onPick: (id: SmartEngineId) => void
  onClose: () => void
}) {
  return (
    <BottomSheet label="Smart model" onClose={onClose}>
      <p className="px-1 pb-2 text-lg font-semibold">Smart model</p>
      {SMART_ENGINES.map((one) => {
        const on = one.id === chosen
        return (
          <button
            key={one.id}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(one.id)}
            className={cn(
              "flex min-h-[60px] w-full items-center gap-3 rounded-[14px] px-2.5 text-left",
              on ? "bg-success/10" : "hover:bg-accent",
            )}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-medium">{one.title}</span>
              <span className="text-[13px] text-muted-foreground">
                {one.sizeLabel} · {one.detail}
              </span>
            </span>
            {on && <CheckIcon aria-label="Chosen" className="size-5 shrink-0 text-success-ink" />}
          </button>
        )
      })}
    </BottomSheet>
  )
}
