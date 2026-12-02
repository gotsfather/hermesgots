/**
 * A project's row, and the band's order: the key bots on one server share a project by, the repos a
 * row names, the rows every connection that answered makes, what each pill keeps and says when it
 * keeps nothing, and when a row's project last moved. The Projects screen draws exactly this, so an
 * order or a row that went wrong is read here with a seeded project and no DOM (AGENTS.md's unit tier).
 *
 * Only relative pure modules and type-only imports, so `node --experimental-strip-types` loads it
 * without the app's alias or a store behind it.
 */
import type { Profile } from "./db.ts"
import type { HermesProject, HermesProjectFolder } from "./hermes.ts"
import { keptBy } from "./chat-list.ts"
import { connectionKey } from "./connection.ts"
import { formatDate, formatRelative } from "./format.ts"

const DAY_MS = 86_400_000

/** A project by its server and id: bots on one server share its projects. */
export const projectKey = (server: { baseUrl: string; apiKey: string }, projectId: string) =>
  `${connectionKey(server)}\n${projectId}`

/** A repo as `user/repo`; any other folder by its label or name, never its path. */
export function folderName(folder: HermesProjectFolder) {
  return (
    folder.repo ?? folder.label ?? folder.path.split(/[\\/]/).filter(Boolean).at(-1) ?? folder.path
  )
}

/** One project as the list draws it: the bot's server it came from, the project, and when it moved. */
export interface ProjectRow {
  key: string
  profile: Profile
  project: HermesProject
  at: number
}

/** The project's git repos (its folders when none is a repo), as the row's line names them. */
export function reposOf(project: HermesProject) {
  const repos = project.folders.filter((folder) => folder.git)
  return {
    git: repos.length > 0,
    names: (repos.length ? repos : project.folders).map(folderName).join(", "),
  }
}

/**
 * Every answered connection's projects as rows: bots that share a server see the same projects, so the
 * first bot of a connection keeps them and a twin bot adds nothing.
 */
export function rowsOf(
  profiles: readonly Profile[],
  lists: ReadonlyMap<string, HermesProject[]>,
): ProjectRow[] {
  const rows = new Map<string, ProjectRow>()
  const answered = new Set<string>()
  for (const profile of profiles) {
    if (profile.disabled) continue
    const connection = connectionKey(profile)
    if (answered.has(connection)) continue
    answered.add(connection)
    for (const project of lists.get(connection) ?? []) {
      const key = projectKey(profile, project.id)
      rows.set(key, { key, profile, project, at: project.lastActiveAt ?? project.createdAt })
    }
  }
  return [...rows.values()]
}

/**
 * One flat band in Chat's order (G3): the pinned projects first, `pinnedAt` ascending so the oldest
 * pin is on top, then the rest by when they last moved, newest first — and a tie on both by key, so
 * two devices draw the same order. A project is pinned by carrying the clock, as the row's pin line
 * reads it; nothing here is grouped by state.
 */
export function orderProjects(rows: readonly ProjectRow[]) {
  return [...rows].sort((a, b) => {
    const aPin = a.project.pinnedAt
    const bPin = b.project.pinnedAt
    // A project that carries no pin clock is not in the pinned band, so the pins stand above the rest.
    const pinned = Number(bPin !== undefined) - Number(aPin !== undefined)
    if (pinned) return pinned
    if (aPin !== undefined && bPin !== undefined) {
      // A pin stored before the app kept a clock holds 0, which reads as the earliest and so keeps
      // the top of the group.
      const pin = aPin - bPin
      if (pin) return pin
    }
    return b.at - a.at || (a.key < b.key ? -1 : 1)
  })
}

/** The pills the Projects list narrows by: All, and the one pill that draws what was put away. */
export type ProjectFilter = "all" | "archived"

/**
 * The pills, each with the words it wears and the sentence it says when it keeps nothing. A pill and
 * its emptiness are worded together here rather than on the screen, as a chat's are in `chat-list.ts`.
 */
export const PROJECT_FILTERS: readonly { key: ProjectFilter; label: string; empty: string }[] = [
  { key: "all", label: "All", empty: "No projects yet." },
  { key: "archived", label: "Archived", empty: "No archived projects." },
]

/**
 * The rows one pill keeps: the archive mark's one rule, `keptBy` from `chat-list.ts` — Archived keeps
 * an archived project and every other pill, All included, drops one. A pill narrows the band and
 * never re-orders it, since it is handed the screen's order.
 */
export function filterProjectRows(
  rows: readonly ProjectRow[],
  filter: ProjectFilter,
): ProjectRow[] {
  return rows.filter((row) => keptBy(filter, row.project))
}

/** What a pill says when it keeps nothing, by its key. */
export function emptyProjects(filter: ProjectFilter) {
  return (PROJECT_FILTERS.find((entry) => entry.key === filter) ?? PROJECT_FILTERS[0]).empty
}

/** A row's when: how long ago within a day, else the date it was. */
export function projectWhen(at: number, now: number) {
  if (now - at < DAY_MS) return formatRelative(at, now)
  return formatDate(at)
}
