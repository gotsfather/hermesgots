/**
 * A note's text: the markdown a `.md` file holds, read from a URL the host signed for it or a blob URL
 * of one this device staged. The Previewer draws a note as the thread draws a reply, so it needs the
 * file's words rather than an address to point an element at.
 *
 * This is `text-read.ts`'s read with a note's row: the cap the media route serves a download under,
 * and the noun a refusal names in the sentence the reader meets.
 */
import { readText, type TextRead } from "./text-read.ts"

/** The most a note may weigh: the media route's cap for a file it hands over rather than streams. */
export const NOTE_MAX_BYTES = 25 * 1024 * 1024

export type NoteRead = TextRead

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>

/** The markdown of the note at `url`, or why it couldn't be read. */
export async function readNote(
  url: string,
  options: { fetch: Fetch; limit?: number; timeoutMs?: number; signal?: AbortSignal },
): Promise<NoteRead> {
  return readText(url, {
    ...options,
    limit: options.limit ?? NOTE_MAX_BYTES,
    what: "note",
  })
}
