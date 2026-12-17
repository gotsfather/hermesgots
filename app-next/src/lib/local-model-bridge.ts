/**
 * What the model card asks of the phone: which model it recommends and holds, starting a download,
 * deleting one and choosing which one the Bubble uses. The live bridge is the Capacitor plugin.
 */
import { Capacitor, registerPlugin } from "@capacitor/core"

import type { LocalModelId, LocalModelsState } from "@/lib/local-model"
import { isNative } from "@/lib/platform"

const PLUGIN = "LocalStt"

interface LocalSttPlugin {
  state(): Promise<LocalModelsState>
  download(options: { model: LocalModelId }): Promise<void>
  remove(options: { model: LocalModelId }): Promise<void>
  select(options: { model: LocalModelId }): Promise<void>
}

const LocalStt = registerPlugin<LocalSttPlugin>(PLUGIN)

export interface LocalModelBridge {
  available: () => boolean
  state: () => Promise<LocalModelsState | undefined>
  download: (model: LocalModelId) => Promise<void>
  remove: (model: LocalModelId) => Promise<void>
  select: (model: LocalModelId) => Promise<void>
}

export function localModelAvailable() {
  return isNative() && Capacitor.isPluginAvailable(PLUGIN)
}

async function quietly(task: () => Promise<unknown>, label: string) {
  try {
    await task()
  } catch (error) {
    console.debug(`[gots] ${label}`, error)
  }
}

export const liveLocalModelBridge: LocalModelBridge = {
  available: localModelAvailable,
  state: async () => {
    if (!localModelAvailable()) return
    try {
      return await LocalStt.state()
    } catch {
      return
    }
  },
  download: (model) => quietly(() => LocalStt.download({ model }), "downloading a transcription model"),
  remove: (model) => quietly(() => LocalStt.remove({ model }), "deleting a transcription model"),
  select: (model) => quietly(() => LocalStt.select({ model }), "choosing a transcription model"),
}
