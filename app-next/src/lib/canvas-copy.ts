/**
 * A canvas's own data while its page is open, read from its host into memory: every collection
 * swept a page at a time once the page opens, then every read the page makes answered from that
 * copy. A write goes to the host, and its answer is folded in. Nothing is kept on the device, so a
 * canvas needs its host to open, as the spec says.
 */
import {
  applyWrite,
  byCodePoint,
  inOrder,
  LIST_MAX,
  PAGE_MAX,
  type CanvasCopy,
  type CanvasDoc,
  type CanvasWrite,
} from "@/lib/canvas-bridge"
import { callCanvas, dataPage } from "@/lib/canvas-host"
import { READ_TIMEOUT_MS, WRITE_TIMEOUT_MS } from "@/lib/freshness"
import { pluginCall, type HostConnection } from "@/lib/plugin-info"

export interface OnlineCopy extends CanvasCopy {
  /** Sends a page's write to the host and folds the answer into the copy. */
  write(call: CanvasWrite): Promise<unknown>
  /** Stops the sweep. */
  close(): void
}

/** Collections over this many documents are read a page at a time when asked, not swept. */
const SWEEP_MAX = LIST_MAX

export function onlineCopy(host: HostConnection, id: string): OnlineCopy {
  const stop = new AbortController()
  let rows: CanvasDoc[] = []
  const counts = new Map<string, number>()
  let whole = false
  const swept = (async () => {
    try {
      const catalogue = (await pluginCall(host, `/canvases/${encodeURIComponent(id)}/data`, {
        signal: AbortSignal.any([stop.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
      })) as { collections?: { collection?: unknown; count?: unknown }[] }
      const names = (catalogue.collections ?? []).flatMap((c) =>
        typeof c.collection === "string"
          ? [{ name: c.collection, count: Number(c.count) || 0 }]
          : [],
      )
      let all = true
      for (const { name, count } of names) {
        counts.set(name, count)
        if (count > SWEEP_MAX) {
          all = false
          continue
        }
        let after: string | null = null
        do {
          const page = await dataPage(
            host,
            id,
            name,
            after,
            PAGE_MAX,
            AbortSignal.any([stop.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
          )
          rows.push(...page.docs)
          counts.set(name, page.count)
          after = page.next
        } while (after)
      }
      rows = inOrder(rows)
      whole = all
    } catch {
      // A sweep that broke off leaves a partial copy, which the page is told it is.
      whole = false
    }
  })()

  const of = (collection: string) => rows.filter((r) => r.collection === collection)
  return {
    async docs(collection) {
      await swept
      return of(collection)
    },
    async get(collection, docId) {
      await swept
      return rows.find((r) => r.collection === collection && r.id === docId)
    },
    async page(collection, after, limit) {
      await swept
      const held = of(collection)
      if (held.length || (counts.get(collection) ?? 0) <= SWEEP_MAX) {
        // A keyset, as the host's own page is: the rows after `after`, whether or not it's still there.
        const past = after === null ? 0 : held.findIndex((r) => byCodePoint(r.id, after) > 0)
        const start = past === -1 ? held.length : past
        const cut = held.slice(start, start + limit)
        const more = start + limit < held.length
        return { rows: cut, next: more ? (cut.at(-1)?.id ?? null) : null }
      }
      // Too big to sweep: the host's own page.
      const page = await dataPage(host, id, collection, after, limit)
      return { rows: page.docs, next: page.next }
    },
    async count(collection) {
      await swept
      return counts.get(collection) ?? of(collection).length
    },
    async whole() {
      await swept
      return whole
    },
    async write(call) {
      // The sweep's pages are older than any write, so a write waits for it rather than being
      // folded under rows and a count the host gave before it.
      await swept
      const args =
        call.method === "put"
          ? { collection: call.collection, id: call.id, doc: call.doc }
          : { collection: call.collection, id: call.id }
      const value = await callCanvas(host, id, `data.${call.method}`, args, {
        timeout: WRITE_TIMEOUT_MS,
      })
      const next = applyWrite(rows, call, value)
      if (next) {
        const had = rows.some((r) => r.collection === call.collection && r.id === call.id)
        const has = next.some((r) => r.collection === call.collection && r.id === call.id)
        if (had !== has)
          counts.set(call.collection, (counts.get(call.collection) ?? 0) + (has ? 1 : -1))
        rows = next
      }
      return value
    },
    close() {
      stop.abort()
    },
  }
}
