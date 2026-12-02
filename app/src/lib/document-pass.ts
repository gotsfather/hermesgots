/**
 * One synced document's pass, with a deployment that refuses it kept to itself: a sync function
 * older than the document answers "Unknown document", and that pass must not take the account's
 * other documents down with it — they run in one `Promise.all`. The refusal is noted where the
 * verbose console reads it, and the documents beside it still land.
 */
import { noteFailure } from "./report.ts"

export async function documentPass(what: string, pass: () => Promise<unknown>): Promise<void> {
  try {
    await pass()
  } catch (error) {
    noteFailure(what, error)
  }
}
