/**
 * The sheet a Code session picks its project in: the chosen bot's projects, drawn with the Projects
 * list's own row (`ProjectItem`), narrowed by a search at its top. It is the one list a reader picks
 * a project from, so a project still cloning or one whose clone failed stands as that list draws it
 * and takes no press, and a ready one that can't start a session says why. Archived projects are
 * absent: there is nothing to start in one.
 */
import { useEffect, useMemo, useState } from "react"
import { PlusIcon } from "lucide-react"

import { ProjectItem, orderProjects, type ProjectRow } from "@/components/project-row"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { SearchField } from "@/components/search-field"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { labelOf } from "@/lib/bot-name"
import { startBlocked } from "@/lib/code"
import { projectKey } from "@/lib/project-list"
import { serverConfig } from "@/lib/connection"
import type { Profile } from "@/lib/db"
import { filterByFuzzy } from "@/lib/fuzzy"
import { useChanges } from "@/lib/live"
import { quietly } from "@/lib/report"
import { readProjects, useProjects } from "@/lib/projects"
import { useBotLabels } from "@/lib/use-bot-labels"

export function ProjectSheet({
  open,
  onOpenChange,
  bot,
  chosen,
  onPick,
  onNewProject,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Whose projects the sheet lists: the bot the session would start on. */
  bot: Profile
  /** The project key the pill holds, so the row it holds reads as picked. */
  chosen?: string
  onPick: (key: string) => void
  /** New project, for a bot that has none: the Projects list is where one is made. */
  onNewProject: () => void
}) {
  return (
    <Popup open={open} onOpenChange={onOpenChange}>
      <PopupContent initialFocus={false} dataSlot="project-sheet">
        <PopupHeader className="min-h-16">
          <PopupTitle>Project</PopupTitle>
        </PopupHeader>
        {/*
          The list is a visit's own: it mounts with the sheet, so its search starts empty and its
          read is made as the sheet opens rather than when the screen does.
        */}
        <Picks bot={bot} chosen={chosen} onPick={onPick} onNewProject={onNewProject} />
      </PopupContent>
    </Popup>
  )
}

function Picks({
  bot,
  chosen,
  onPick,
  onNewProject,
}: {
  bot: Profile
  chosen?: string
  onPick: (key: string) => void
  onNewProject: () => void
}) {
  const { baseUrl, apiKey } = serverConfig(bot)
  const server = { baseUrl, apiKey }
  const projects = useProjects(server)
  // Only this host's changes: the sheet lists one bot's projects, so another server's news is no
  // reason to read this one again.
  const changes = useChanges("projects", server)
  const labels = useBotLabels()
  const [query, setQuery] = useState("")
  // The rows' "when" is read once per visit, as the sheet's own clock: nothing here waits on a timer.
  const [now] = useState(() => Date.now())

  const refresh = () =>
    void readProjects(server).catch(quietly("Reading projects"))

  // Filled as the sheet opens, and again when the bot's host says a project moved. A host that
  // answers nothing leaves the sheet saying so rather than drawing a list it never read.
  useEffect(() => {
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a fresh read per open, host and change
  }, [baseUrl, apiKey, changes])

  // The Projects list's own order. One bot's list has nothing to fold, and the rows are rebuilt only
  // when the list or the bot moves — not on every keystroke in the search above.
  const listed = useMemo<ProjectRow[]>(
    () =>
      orderProjects(
        (projects ?? [])
          .filter((project) => !project.archived)
          .map((project) => ({
            key: projectKey({ baseUrl, apiKey }, project.id),
            profile: bot,
            project,
            at: project.lastActiveAt ?? project.createdAt,
          })),
      ),
    [projects, bot, baseUrl, apiKey],
  )
  const shown = filterByFuzzy(listed, query, (row) => [
    row.project.name,
    row.project.description ?? undefined,
  ])

  return (
    <div className="flex min-h-0 flex-col gap-3 px-4 pb-4">
      <SearchField value={query} onChange={setQuery} label="Search projects" />
      {projects === undefined ? (
        <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
          <Spinner className="size-4" /> Reading projects…
        </p>
      ) : listed.length === 0 ? (
        <div className="flex flex-col items-start gap-3 px-1 py-2">
          <p className="text-sm text-muted-foreground">No projects on {labelOf(labels, bot)}.</p>
          <Button variant="outline" className="h-11 rounded-full" onClick={onNewProject}>
            <PlusIcon /> New project
          </Button>
        </div>
      ) : shown.length === 0 ? (
        <p className="px-1 py-2 text-sm text-muted-foreground">No projects match.</p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((row) => {
            // A ready project that cannot start a session is drawn with its reason; a project still
            // cloning or one whose clone failed is drawn as the Projects list draws it. None of them
            // is a press — `picking` is what takes the press away.
            const blocked = row.project.status === "ready" ? startBlocked(row.project) : undefined
            return (
              <li key={row.key}>
                <ProjectItem
                  row={row}
                  now={now}
                  onChanged={refresh}
                  picking
                  blocked={blocked}
                  onOpen={blocked ? undefined : () => onPick(row.key)}
                  // The key the pill holds is a connection key, not the route key the pane selects
                  // by, so the pick is said here rather than through `pane`.
                  picked={row.key === chosen}
                />
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
