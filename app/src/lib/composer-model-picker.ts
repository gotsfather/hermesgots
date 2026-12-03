/**
 * The composer's model picker, as a rule and as a read: whether this device offers a model to pick,
 * and so whether a run may name the one a chat holds. Two facts, both needed — Developer Settings is
 * on, and its Composer Model Picker switch is with it — the same pair `progressRemindersShown` reads
 * (`progress-reminder.ts`). A setting nobody has written is off, which is what keeps a fresh install,
 * and every device that never asked for it, on the model Hermes is configured with.
 *
 * Its own leaf, so the composer, the send paths and a chat's screen all ask one rule rather than keep
 * three copies of a boolean (ADR 0193).
 */
import { useLiveQuery } from "dexie-react-hooks"

import { getSettings, type Conversation, type Settings } from "@/lib/db"
import { pickOf } from "@/lib/model-pick"

export function composerModelPickerShown(
  settings: Pick<Settings, "developer" | "composerModelPicker"> | null | undefined,
): boolean {
  return Boolean(settings?.developer && settings.composerModelPicker)
}

/**
 * The rule above, kept live for a screen: a press in Settings reaches an open composer the way the
 * Charm's switch reaches its rows. `undefined` until the row has been read, so a caller can wait
 * rather than decide a screen on a frame with no answer at all.
 */
export function useComposerModelPicker(): boolean | undefined {
  return useLiveQuery(async () => composerModelPickerShown(await getSettings()), [])
}

/**
 * The pick a run names: the chat's own, and only while the picker is on. Off, a pick already on the
 * row is dormant — kept where it is and read by nothing — so a send names no model and Hermes runs
 * its configured one with every fallback behind it. The one answer both send paths take.
 */
export async function pickForRun(chat: Pick<Conversation, "modelChoice">) {
  return composerModelPickerShown(await getSettings()) ? pickOf(chat) : undefined
}
