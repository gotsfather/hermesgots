/**
 * Dictation in the Mac app: the same Fluid Speech Pro and Smart models the phone downloads, run by
 * the shell (`src-tauri/dictation`), and hold to dictate — a key held in any app records a take, an
 * overlay at the bottom of the screen shows it, and the words are copied and pasted where the person
 * was typing. These are the shell's commands as the page calls them.
 */
import { desktopInvoke, isDesktop } from "@/lib/desktop"
import type { CleanupMode, LocalModelId, LocalModelsState } from "@/lib/local-model"
import type { LocalModelBridge } from "@/lib/local-model-bridge"

/** A key held on its own to dictate: each is a modifier, so holding it types nothing. */
export type HoldKey = "rightOption" | "rightCommand" | "rightControl" | "fn"

/** What the overlay draws while the key is held. */
export type HoldLook = "dune" | "compact"

export interface HoldSettings {
  enabled: boolean
  key: HoldKey
  look: HoldLook
}

export const HOLD_KEYS: { id: HoldKey; title: string }[] = [
  { id: "rightOption", title: "Right Option ⌥" },
  { id: "rightCommand", title: "Right Command ⌘" },
  { id: "rightControl", title: "Right Control ⌃" },
  { id: "fn", title: "Fn 🌐" },
]

export const HOLD_LOOKS: { id: HoldLook; title: string; detail: string }[] = [
  { id: "dune", title: "Dune", detail: "Your words as they are heard" },
  { id: "compact", title: "Compact", detail: "A small bar with the level and the time" },
]

export const DEFAULT_HOLD: HoldSettings = { enabled: false, key: "rightOption", look: "dune" }

export function holdKeyName(key: HoldKey): string {
  return HOLD_KEYS.find((one) => one.id === key)?.title ?? key
}

export function holdLookName(look: HoldLook): string {
  return HOLD_LOOKS.find((one) => one.id === look)?.title ?? look
}

/** What macOS has allowed: Accessibility pastes, Input Monitoring hears the key in other apps. */
export interface HoldPermissions {
  accessibility: boolean
  inputMonitoring: boolean
}

export type HoldPermission = keyof HoldPermissions

/** Whether the shell can run the models here, and why not where it can't. */
export interface DesktopAvailability {
  available: boolean
  problem?: string
}

export interface HoldBridge {
  available: () => boolean
  availability: () => Promise<DesktopAvailability>
  settings: () => Promise<HoldSettings>
  setSettings: (settings: HoldSettings) => Promise<void>
  permissions: () => Promise<HoldPermissions>
  request: (which: HoldPermission) => Promise<void>
}

export const liveHoldBridge: HoldBridge = {
  available: isDesktop,
  availability: () => desktopInvoke("dictation_available"),
  settings: async () => ({
    ...DEFAULT_HOLD,
    ...(await desktopInvoke<Partial<HoldSettings>>("hold_settings")),
  }),
  setSettings: (settings) => desktopInvoke("hold_set_settings", { settings }),
  permissions: () => desktopInvoke("hold_permissions"),
  request: (which) => desktopInvoke("hold_request_permission", { which }),
}

/** The Mac's models, behind the same bridge the phone's plugin answers. */
export const desktopModelBridge: LocalModelBridge = {
  available: isDesktop,
  state: async () => {
    try {
      return await desktopInvoke<LocalModelsState>("dictation_state")
    } catch (error) {
      console.debug("[gots] reading the Mac's transcription models", error)
      return undefined
    }
  },
  download: (model: LocalModelId) => desktopInvoke("dictation_download", { model }),
  remove: (model: LocalModelId) => desktopInvoke("dictation_remove", { model }),
  select: (model: LocalModelId) => desktopInvoke("dictation_select", { model }),
  setCleanup: (mode: CleanupMode) => desktopInvoke("dictation_set_cleanup", { mode }),
  transcribe: (wav: string) => desktopInvoke("dictation_transcribe", { wav }),
  clean: (text: string) => desktopInvoke("dictation_clean", { text }),
}

/** Mirrors Developer's Smart Cleanup switch, so a take started by the key honours it. */
export async function setDesktopSmartCleanup(on: boolean) {
  if (!isDesktop()) return
  await desktopInvoke("dictation_set_smart_switch", { on }).catch((error: unknown) =>
    console.debug("[gots] setting smart cleanup on the Mac", error),
  )
}

/** What a finished take's words did: always copied, pasted where something had focus. */
export interface Delivered {
  copied: boolean
  pasted: boolean
}

export function deliverTake(text: string): Promise<Delivered> {
  return desktopInvoke("hold_deliver", { text })
}

export function showHoldOverlay(visible: boolean): Promise<void> {
  return desktopInvoke("hold_overlay", { visible })
}
