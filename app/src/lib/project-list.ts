/**
 * A project's row, and the band's order: the key bots on one server share a project by, the repos a
 * row names, the rows every connection that answered makes, and when a row's project last moved. The
 * Projects screen draws exactly this, so an order or a row that went wrong is read here with a seeded
 * project and no DOM (AGENTS.md's unit tier).
 *
 * Only relative pure modules and type-only imports, so `node --experimental-strip-types` loads it
 * without the app's alias or a store behind it.
 */
import type { Profile } from "./db.ts"
import type { HermesProject, HermesProjectFolder } from "./hermes.ts"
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

/** Pinned first, the most recently pinned on top, then the most recently active. */
export function orderProjects(rows: readonly ProjectRow[]) {
  return [...rows].sort(
    (a, b) => (b.project.pinnedAt ?? 0) - (a.project.pinnedAt ?? 0) || b.at - a.at,
  )
}

/** A row's when: how long ago within a day, else the date it was. */
export function projectWhen(at: number, now: number) {
  if (now - at < DAY_MS) return formatRelative(at, now)
  return formatDate(at)
}
