/**
 * What the model card asks of the phone: which model it recommends and holds, starting a download,
 * deleting one and choosing which one the Bubble uses. The live bridge is the Capacitor plugin.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import type { CleanupMode, LocalModelId, LocalModelsState } from "@/lib/local-model"
import { isNative } from "@/lib/platform"

const PLUGIN = "LocalStt"

interface LocalSttPlugin {
  state(): Promise<LocalModelsState>
  download(options: { model: LocalModelId }): Promise<void>
  remove(options: { model: LocalModelId }): Promise<void>
  select(options: { model: LocalModelId }): Promise<void>
  setCleanup(options: { mode: CleanupMode }): Promise<void>
  transcribe(options: { wav: string }): Promise<{ text: string }>
  clean(options: { text: string }): Promise<{ text: string; smart?: boolean }>
}

const LocalStt = registerPlugin<LocalSttPlugin>(PLUGIN)

export interface LocalModelBridge {
  available: () => boolean
  state: () => Promise<LocalModelsState | undefined>
  download: (model: LocalModelId) => Promise<void>
  remove: (model: LocalModelId) => Promise<void>
  select: (model: LocalModelId) => Promise<void>
  setCleanup: (mode: CleanupMode) => Promise<void>
  /** Turns one base64 16 kHz mono WAV piece into words on the phone. */
  transcribe: (wav: string) => Promise<{ text: string }>
  /** Tidies a finished local take's words on the phone: Smart when chosen and ready, else as heard. */
  clean: (text: string) => Promise<{ text: string; smart?: boolean }>
}

export function localModelAvailable() {
  return isNative() && Capacitor.isPluginAvailable(PLUGIN)
}

export const liveLocalModelBridge: LocalModelBridge = {
  available: localModelAvailable,
  state: async () => {
    if (!localModelAvailable()) return
    try {
      return await LocalStt.state()
    } catch (error) {
      console.debug("[gots] reading the transcription models", error)
      return
    }
  },
  download: (model) => LocalStt.download({ model }),
  remove: (model) => LocalStt.remove({ model }),
  select: (model) => LocalStt.select({ model }),
  setCleanup: (mode) => LocalStt.setCleanup({ mode }),
  transcribe: (wav) => LocalStt.transcribe({ wav }),
  clean: (text) => LocalStt.clean({ text }),
}
