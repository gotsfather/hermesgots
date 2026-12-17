/**
 * What the Bubble settings screen asks of the phone and the app's store, as one object the
 * component tier can stand in for. The live one is the app's own bridge.
 */
import {
  bubbleAvailable,
  bubbleState,
  disableBubble,
  enableBubble,
  mirrorBubble,
  onAppReturn,
  openBubbleAccessibility,
  openBubbleBattery,
  openBubbleOverlay,
  requestBubbleMicrophone,
  setBubbleLocalTranscription,
} from "@/lib/bubble"
import type { BubbleState } from "@/lib/bubble-setup"
import { db } from "@/lib/db"
import { setBubbleProfile } from "@/lib/device-settings"

export interface BubbleBridge {
  available: () => boolean
  state: () => Promise<BubbleState | undefined>
  setLocalTranscription: (on: boolean) => Promise<void>
  requestMicrophone: () => Promise<boolean>
  enable: () => Promise<{ started: boolean; reason?: string }>
  disable: () => Promise<void>
  openOverlay: () => Promise<string | undefined>
  openAccessibility: () => Promise<string | undefined>
  openBattery: () => Promise<string | undefined>
  setBot: (id: string) => Promise<void>
  onReturn: (listener: () => void) => () => void
}

export const liveBubbleBridge: BubbleBridge = {
  available: bubbleAvailable,
  state: bubbleState,
  setLocalTranscription: setBubbleLocalTranscription,
  requestMicrophone: requestBubbleMicrophone,
  enable: enableBubble,
  disable: disableBubble,
  openOverlay: openBubbleOverlay,
  openAccessibility: openBubbleAccessibility,
  openBattery: openBubbleBattery,
  setBot: async (id) => {
    const bot = await db.profiles.get(id)
    if (!bot) return
    await setBubbleProfile(id)
    await mirrorBubble(bot)
  },
  onReturn: onAppReturn,
}
