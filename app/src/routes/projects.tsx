import { useCallback, useEffect, useMemo, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { FolderKanbanIcon, PlusIcon, RefreshCwIcon } from "lucide-react"
import { Navigate } from "react-router"

import { HOST_WORK_MS, LIST_MS, SAFETY_MS } from "@/lib/freshness"
import { ChatHeader } from "@/components/chat/chat-header"
import { ItemGroup } from "@/components/item-list"
import { NewProjectPopup } from "@/components/new-project"
import { ProjectRowItem } from "@/components/project-row"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { connectionKey } from "@/lib/connection"
import { listEnabledProfiles } from "@/lib/db"
import { usePluginFeatureByServer } from "@/lib/features"
import type { HermesConfig } from "@/lib/hermes"
import { COLUMN, HEADER_BUTTON, PAGE_BODY } from "@/lib/layout"
import { useAllLive, useAnyChange } from "@/lib/live"
import { itemToOpen, useProjectsPane, type FeaturePane } from "@/lib/pane"
import { usePoll } from "@/lib/poll"
import { orderProjects, rowsOf } from "@/lib/project-list"
import { makingProject, syncProjects, useProjectsCopy } from "@/lib/projects"
import { createSignal, createStore } from "@/lib/store"
import { tell } from "@/lib/tell"
import { cn } from "@/lib/utils"

/** Asks the list to open the New project sheet, from the empty pane beside it. */
const newProjectAsked = createSignal()

/** The projects the list shows that can be opened, top first, as `<bot>/<project>`. */
const openable = createStore<string[] | undefined>(undefined)

/** Projects: every bot's Hermes Projects, and one project's detail beside them where there's room. */
export function ProjectsPage() {
  const pane = useProjectsPane()
  const keys = openable.use()
  if (!pane) return <ProjectsList />
  if (!keys) return null
  const open = itemToOpen("projects", keys)
  if (open) return <Navigate to={`/projects/${open}`} replace />
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
        <FolderKanbanIcon className="size-8" aria-hidden />
      </span>
      <h2 className="text-lg font-semibold tracking-tight">No projects yet</h2>
      <Button size="lg" className="h-12 rounded-full px-5" onClick={() => newProjectAsked.notify()}>
        <PlusIcon /> New project
      </Button>
    </div>
  )
}

/** The list kept on screen beside the open project (see `useProjectsPane`). */
export function ProjectsPane({ pane }: { pane: FeaturePane }) {
  return <ProjectsList pane={pane} />
}

/**
 * Hermes Projects from every bot, drawn from this device's kept list first and each host's answer
 * as it lands: pinned ones on top, then the most recently worked on.
 */
function ProjectsList({ pane }: { pane?: FeaturePane }) {
  const profiles = useLiveQuery(listEnabledProfiles, [])
  const [now, setNow] = useState(() => Date.now())
  const [tick, setTick] = useState(0)
  const [loading, setLoading] = useState(false)
  const refresh = useCallback(() => {
    setLoading(true)
    setTick((n) => n + 1)
  }, [])

  // One server per connection, from the first enabled bot on it: a twin bot reads the same list.
  const servers = useMemo(() => {
    const unique = new Map<string, HermesConfig>()
    for (const profile of profiles ?? [])
      if (profile.apiKey && !unique.has(connectionKey(profile)))
        unique.set(connectionKey(profile), { baseUrl: profile.baseUrl, apiKey: profile.apiKey })
    return [...unique.values()]
  }, [profiles])

  const lists = useProjectsCopy(servers)
  const features = usePluginFeatureByServer(servers, "projects")
  const streaming = useAllLive(profiles)
  const changes = useAnyChange("projects")

  usePoll(refresh, streaming ? SAFETY_MS : LIST_MS, [], { immediate: false })

  const all = useMemo(
    () => (profiles ? orderProjects(rowsOf(profiles, lists)) : []),
    [profiles, lists],
  )
  const rows = all.filter((row) => !row.project.archived)
  const archived = all.filter((row) => row.project.archived)
  const cloning = all.some((row) => makingProject(row.project))
  usePoll(() => setTick((n) => n + 1), HOST_WORK_MS, [], {
    active: Boolean(cloning && !streaming),
    immediate: false,
    onShow: false,
  })

  // Read as the screen opens, when a server says its projects changed, and on the list's own beat.
  // The store draws the answer, so a host that doesn't answer leaves the rows where they were. The
  // rows' own words ("2h ago") are read from the moment the read settled.
  useEffect(() => {
    if (!servers.length) return
    let live = true
    void syncProjects(servers).then(() => {
      if (!live) return
      setNow(Date.now())
      setLoading(false)
    })
    return () => {
      live = false
    }
  }, [servers, tick, changes])

  // A bot can make a project where its connection answered that its plugin has them: there are no
  // per-bot results left to read that from.
  const withPlugin = (profiles ?? []).filter(
    (profile) => Boolean(profile.apiKey) && features[connectionKey(profile)] === "yes",
  )
  const [creating, setCreating] = useState(false)

  // The detail pane opens the one opened last, else the top one; it waits for the first list.
  // Everything that opens counts, a failed project's page included: only one still cloning has none.
  const keys =
    profiles && lists.size > 0
      ? rows
          .filter((row) => row.project.status !== "cloning")
          .map((row) => `${row.profile.id}/${row.project.id}`)
      : undefined
  const joined = keys?.join("\n")
  useEffect(() => {
    openable.set(joined === undefined ? undefined : joined ? joined.split("\n") : [])
  }, [joined])
  useEffect(() => newProjectAsked.subscribe(() => setCreating(true)), [])

  // "Loading" is only the truth while the screen has a server to read and no list at all; once one
  // is held, an empty band is a fact the reader can act on.
  const waiting = servers.length > 0 && lists.size === 0

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ChatHeader
        pinned
        heading
        showBot={false}
        title="Projects"
        actions={
          <Button
            variant="outline"
            size="icon-lg"
            className={HEADER_BUTTON}
            onClick={refresh}
            disabled={loading}
            aria-label="Refresh"
          >
            {loading ? <Spinner /> : <RefreshCwIcon />}
          </Button>
        }
      />

      <div
        className={cn(PAGE_BODY, "flex flex-col gap-4 pb-[max(2rem,env(safe-area-inset-bottom))]")}
      >
        {waiting ? (
          <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
            <Spinner className="size-4" /> Loading projects…
          </p>
        ) : rows.length > 0 ? (
          <ul className="flex flex-col">
            {rows.map((row) => (
              <li key={row.key}>
                <ProjectRowItem row={row} now={now} pane={pane} onChanged={refresh} />
              </li>
            ))}
          </ul>
        ) : lists.size > 0 ? (
          <p className="px-1 text-sm text-muted-foreground">No projects yet.</p>
        ) : null}
        {archived.length > 0 && (
          <ItemGroup group={{ key: "closed", label: "Archived", items: archived, folded: true }}>
            {archived.map((row) => (
              <li key={row.key}>
                <ProjectRowItem row={row} now={now} pane={pane} onChanged={refresh} />
              </li>
            ))}
          </ItemGroup>
        )}
      </div>

      {withPlugin.length > 0 && (
        <div className="pointer-events-none sticky bottom-0 mt-auto flex justify-end px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className={cn(COLUMN, "flex justify-end")}>
            <Button
              data-toast-above
              size="lg"
              className="pointer-events-auto h-12 rounded-full px-5 shadow-lg"
              onClick={() => setCreating(true)}
            >
              <PlusIcon /> New project
            </Button>
          </div>
        </div>
      )}
      <NewProjectPopup
        open={creating}
        onOpenChange={setCreating}
        profiles={withPlugin}
        onCreated={(profile, name) => {
          tell.success(`Creating ${name} on ${profile.name}`)
          refresh()
        }}
      />
    </div>
  )
}
