/**
 * What each pill of the Code list keeps. A resolved session is put away: it shows only under the
 * Resolved pill, and no other pill, All included, draws it. A discarded or archived session is kept
 * by no pill at all — its project's Sessions tab is the only way back to it (ADR 0202).
 */

/** The pills Code wears, which are the filters that are not a project's chip. */
export type CodePill = "all" | "afk" | "resolved"

export type CodeFilter = CodePill | { project: string }

interface Closable {
  afk?: boolean
  resolvedAt?: number
  discardedAt?: number
  archived?: boolean
}

/** How a session was put away, the discard winning as it does in `sessionState`. */
export function closedAs(c: Closable): "resolved" | "discarded" | undefined {
  if (c.discardedAt) return "discarded"
  if (c.resolvedAt) return "resolved"
  return undefined
}

/** Whether `filter` keeps the session, which belongs to the project `key`. */
export function keeps(filter: CodeFilter, row: { c: Closable; key: string }): boolean {
  if (row.c.archived) return false
  const closed = closedAs(row.c)
  if (filter === "resolved") return closed === "resolved"
  if (closed) return false
  if (filter === "all") return true
  if (filter === "afk") return Boolean(row.c.afk)
  return row.key === filter.project
}

/** The sentence for a pill that keeps nothing. */
export function emptyLine(filter: CodeFilter): string {
  if (filter === "afk") return "No AFK sessions."
  if (filter === "resolved") return "No resolved sessions."
  if (filter === "all") return "No open sessions."
  return "No sessions match."
}
