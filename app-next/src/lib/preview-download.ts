/**
 * Saving the Previewer's open file to this device under its own name. A picture, clip or recording
 * reads its signed address's bytes, which needs its host or a copy already on the device; a note,
 * page or diagram saves the words or drawing the panel already holds.
 */
import { saveBlob } from "./canvas-file.ts"
import { READ_TIMEOUT_MS } from "./freshness.ts"
import type { PreviewFile } from "./preview-file.ts"
import { tell } from "./tell.ts"

/** Whether the header can save the open file: a URL to read, or words or a drawing already held. */
export function canDownload(file: PreviewFile): boolean {
  return file.src !== undefined || file.text !== undefined || file.svg !== undefined
}

/** Saves the open file to this device under its own name, from its URL, words or drawing. */
export async function saveFile(file: PreviewFile): Promise<void> {
  try {
    if (file.src && file.text === undefined && file.svg === undefined) {
      const answer = await fetch(file.src, {
        cache: "force-cache",
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      })
      if (!answer.ok) throw new Error("The host refused the file.")
      saveBlob(await answer.blob(), file.name)
    } else if (file.svg !== undefined) {
      saveBlob(new Blob([file.svg], { type: "image/svg+xml" }), file.name)
    } else {
      saveBlob(
        new Blob([file.text ?? ""], { type: file.type || "text/plain;charset=utf-8" }),
        file.name,
      )
    }
    tell(`Saved ${file.name}`)
  } catch {
    tell.error(`Couldn’t download ${file.name}.`)
  }
}
