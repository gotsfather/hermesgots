/**
 * Saving the Previewer's open file to this device under its own name. A picture, clip or recording
 * reads its signed address's bytes, which needs its host or a copy already on the device; a note,
 * page or diagram saves the words or drawing the panel already holds.
 */
import { READ_TIMEOUT_MS } from "./freshness.ts"
import { hasSavePicker, saveToDevice, saveUrlToDevice } from "./device-save.ts"
import type { PreviewFile } from "./preview-file.ts"
import { tell } from "./tell.ts"

/** Whether the header can save the open file: a URL to read, or words or a drawing already held. */
export function canDownload(file: PreviewFile): boolean {
  return file.src !== undefined || file.text !== undefined || file.svg !== undefined
}

/** Whether an address is a host file the Android save plugin can stream itself. */
const isWebAddress = (src: string) => /^https?:\/\//i.test(src)

/** Saves the open file to this device under its own name, from its URL, words or drawing. */
export async function saveFile(file: PreviewFile): Promise<void> {
  try {
    if (await saveOpenFile(file)) tell(`Saved ${file.name}`)
  } catch {
    tell.error(`Couldn’t download ${file.name}.`)
  }
}

/** Hands the open file to the device, streaming a host file's address on Android when it can. */
async function saveOpenFile(file: PreviewFile): Promise<boolean> {
  if (file.src && file.text === undefined && file.svg === undefined) {
    if (isWebAddress(file.src) && hasSavePicker())
      return saveUrlToDevice(file.src, file.name, file.type)
    return saveToDevice(await readHostFile(file.src), file.name)
  }
  const blob =
    file.svg !== undefined
      ? new Blob([file.svg], { type: "image/svg+xml" })
      : new Blob([file.text ?? ""], { type: file.type || "text/plain;charset=utf-8" })
  return saveToDevice(blob, file.name)
}

/** A host file's bytes from its signed address, bounded so a stalled host fails the save. */
async function readHostFile(src: string): Promise<Blob> {
  const answer = await fetch(src, {
    cache: "force-cache",
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  })
  if (!answer.ok) throw new Error("The host refused the file.")
  return answer.blob()
}
