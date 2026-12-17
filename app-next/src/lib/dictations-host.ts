/**
 * A bot's dictation log on its host (`plugin/dictations.py`): the rows History draws, and the row a
 * kept Bubble take is written as. The host is the durable copy; this app has no mirror of it yet, so
 * the page reads the host and the handover only acknowledges what the host has taken.
 */
import { WRITE_TIMEOUT_MS } from "@/lib/freshness"
import { pluginCall, type HostConnection } from "@/lib/plugin-info"
import {
  dictationBody,
  readHostDictation,
  type HostDictation,
  type KeptTake,
} from "@/lib/dictation-take"

const PAGE = 50

/** One bot's dictations, newest first, as its host answers them. */
export async function listDictations(
  host: HostConnection,
  limit = PAGE,
  signal?: AbortSignal,
): Promise<HostDictation[]> {
  const answer = await pluginCall<{ dictations?: unknown[] }>(
    host,
    `/dictations?limit=${limit}`,
    { signal },
  )
  return Array.isArray(answer.dictations)
    ? answer.dictations.flatMap((raw) => {
        const row = readHostDictation(raw)
        return row ? [row] : []
      })
    : []
}

/** Writes a kept take as one Dictation on its bot's host; a blank take writes nothing. */
export async function postDictation(host: HostConnection, take: KeptTake) {
  const body = dictationBody(take)
  if (!body) return
  await pluginCall(host, "/dictations", {
    body,
    signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
  })
}
