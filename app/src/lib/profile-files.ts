/**
 * The files a bot is made of, as its profile holds them: read once when the profile opens, and
 * again whenever one is written — the write's own answer is the list, so a card never draws a date
 * the host didn't just answer.
 *
 * One list per connection, like every other host read the app shares: two bots on one server read
 * the same three files once, and a bot re-linked to another server is a different read.
 */
import { useEffect } from "react"

import { connectionKey } from "@/lib/connection"
import type { Profile } from "@/lib/db"
import {
  deleteProfileFile,
  getProfileFiles,
  writeProfileFile,
  type ProfileFile,
} from "@/lib/hermes"
import { createStore } from "@/lib/store"

/** Every bot's files this device holds, by `connectionKey(profile)`. */
const held = createStore<ReadonlyMap<string, ProfileFile[]>>(new Map())

/** The read each connection is on, so two screens opening at once ask once. */
const asking = new Map<string, Promise<ProfileFile[]>>()

/** One bot's files as the host last answered, or nothing before it has. */
export function useProfileFiles(profile: Profile | undefined): ProfileFile[] | undefined {
  const key = profile ? connectionKey(profile) : ""
  const files = held.use().get(key)
  useEffect(() => {
    if (!profile) return
    void readProfileFiles(profile)
  }, [profile?.id, key]) // eslint-disable-line react-hooks/exhaustive-deps
  return files
}

/** Asks the host for a bot's files, joining the read already out for its connection. */
export function readProfileFiles(profile: Profile): Promise<ProfileFile[]> {
  const key = connectionKey(profile)
  const out = asking.get(key)
  if (out) return out
  const read = getProfileFiles(profile)
    .then((files) => {
      keep(key, files)
      return files
    })
    // A host that can't answer is an answer of nothing, kept: the profile says so rather than
    // reading as one still asking, and a list it already answered stands where one exists.
    .catch(() => {
      const known = held.get().get(key) ?? []
      keep(key, known)
      return known
    })
    .finally(() => asking.delete(key))
  asking.set(key, read)
  return read
}

/**
 * Writes one file and keeps the answer: the whole list, as the host now holds it. A refusal is
 * thrown to the editor, which says it above its bar — nothing is kept from a write that didn't land.
 */
export async function saveProfileFile(
  profile: Profile,
  id: string,
  text: string,
): Promise<ProfileFile[]> {
  const files = await writeProfileFile(profile, id, text)
  keep(connectionKey(profile), files)
  return files
}

/** Removes one file and keeps the answer, as a save does: the whole list, as the host now holds it. */
export async function removeProfileFile(profile: Profile, id: string): Promise<ProfileFile[]> {
  const files = await deleteProfileFile(profile, id)
  keep(connectionKey(profile), files)
  return files
}

function keep(key: string, files: ProfileFile[]) {
  held.set(new Map(held.get()).set(key, files))
}
