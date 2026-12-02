/**
 * A project's row, and the band's order: the key bots on one server share a project by, the repos a
 * row names, the rows every connection that answered makes, what each pill keeps and says when it
 * keeps nothing, the words a search finds a row by, and when a row's project last moved. The Projects
 * screen draws exactly this, so an order or a row that went wrong is read here with a seeded project
 * and no DOM (AGENTS.md's unit tier).
 *
 * Only relative pure modules and type-only imports, so `node --experimental-strip-types` loads it
 * without the app's alias or a store behind it.
 */
import type { Profile } from "./db.ts"
import type { HermesProject, HermesProjectFolder } from "./hermes.ts"
import { botLabels, labelOf } from "./bot-name.ts"
import { keptBy } from "./chat-list.ts"
import { connectionKey } from "./connection.ts"
import { formatDate, formatRelative } from "./format.ts"
import { filterByFuzzy } from "./fuzzy.ts"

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
  /**
   * What this device calls the project's bot (ADR 0149). A project's row draws no bot name, as a
   * chat's row doesn't (ADR 0182), so the label is the one word a search has to find a project's bot
   * by — the same field a chat's row carries for the same reason (`chat-rows.ts`).
   */
  botLabel: string
}

/** The folders a row's line names: the project's git repos, or every folder when none is a repo. */
function foldersOn(project: HermesProject) {
  const repos = project.folders.filter((folder) => folder.git)
  return { git: repos.length > 0, folders: repos.length ? repos : project.folders }
}

/** The project's git repos (its folders when none is a repo), as the row's line names them. */
export function reposOf(project: HermesProject) {
  const { git, folders } = foldersOn(project)
  return { git, names: folders.map(folderName).join(", ") }
}

/**
 * Every answered connection's projects as rows: bots that share a server see the same projects, so the
 * first bot of a connection keeps them and a twin bot adds nothing. Each row is labelled with its bot
 * here, where the rows are composed and a peer set is in hand — a label read against the projects of
 * one connection could name a bot another way than the pickers do.
 */
export function rowsOf(
  profiles: readonly Profile[],
  lists: ReadonlyMap<string, HermesProject[]>,
): ProjectRow[] {
  const labels = botLabels([...profiles])
  const rows = new Map<string, ProjectRow>()
  const answered = new Set<string>()
  for (const profile of profiles) {
    if (profile.disabled) continue
    const connection = connectionKey(profile)
    if (answered.has(connection)) continue
    answered.add(connection)
    for (const project of lists.get(connection) ?? []) {
      const key = projectKey(profile, project.id)
      rows.set(key, {
        key,
        profile,
        project,
        at: project.lastActiveAt ?? project.createdAt,
        botLabel: labelOf(labels, profile),
      })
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

/**
 * A row's words, as the search reads them: the project's name, its description, the repos its own line
 * names — the git ones, else every folder — and the bot's label, which the row draws nowhere and so is
 * the only way to find a project by the bot that holds it (`chat-rows.ts` says the same of a chat).
 */
function wordsIn(row: ProjectRow) {
  const { folders } = foldersOn(row.project)
  return [row.project.name, row.project.description ?? "", ...folders.map(folderName), row.botLabel]
}

/**
 * The band narrowed by the reader's words (G1), in the band's own order: `filterByFuzzy` over what each
 * row says — its name, its description, its repos and its bot — so a project is found by any of them.
 * The ranks `filterByFuzzy` answers with are folded back onto the order it was handed: a search narrows
 * a list, it never re-orders one (ADR 0097's matcher, this list's rule).
 */
export function projectList(rows: readonly ProjectRow[], query: string) {
  const band = orderProjects(rows)
  const kept = new Set(filterByFuzzy(band, query, wordsIn))
  return band.filter((row) => kept.has(row))
}

/** A row's when: how long ago within a day, else the date it was. */
export function projectWhen(at: number, now: number) {
  if (now - at < DAY_MS) return formatRelative(at, now)
  return formatDate(at)
}
