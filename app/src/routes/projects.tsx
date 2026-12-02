import { useCallback, useEffect, useMemo, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { FolderKanbanIcon, PlusIcon } from "lucide-react"
import { Navigate } from "react-router"

import { HOST_WORK_MS, LIST_MS, SAFETY_MS } from "@/lib/freshness"
import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import { CHATS_SEARCH_FIELD_ID, ListFoot } from "@/components/list-foot"
import { NewProjectPopup } from "@/components/new-project"
import { ProjectRowItem } from "@/components/project-row"
import { SearchField } from "@/components/search-field"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { connectionKey } from "@/lib/connection"
import { listEnabledProfiles, saveChatFilter } from "@/lib/db"
import { usePluginFeatureByServer } from "@/lib/features"
import type { HermesConfig } from "@/lib/hermes"
import { PAGE_BODY } from "@/lib/layout"
import { useAllLive, useAnyChange } from "@/lib/live"
import { useXLarge } from "@/lib/media"
import { itemToOpen, useProjectsPane, type FeaturePane } from "@/lib/pane"
import { usePoll } from "@/lib/poll"
import {
  emptyProjects,
  filterProjectRows,
  orderProjects,
  PROJECT_FILTERS,
  projectList,
  rowsOf,
} from "@/lib/project-list"
import { makingProject, syncProjects, useProjectsCopy } from "@/lib/projects"
import { quietly } from "@/lib/report"
import { createSignal, createStore } from "@/lib/store"
import { tell } from "@/lib/tell"
import { useChatFilter } from "@/lib/use-chat-filter"
import { cn } from "@/lib/utils"

/**
 * The list's own address, which is the key its pill is kept under: the filter map holds one pill per
 * list (`chatFilters` in `db.ts`), and a list's address is a key no profile id can be — an id never
 * holds a `/`. The same rule `routes/chats.tsx` keeps with `CHATS_PATH`.
 */
const PROJECTS_PATH = "/projects"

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
  // Whether the reads this screen asked for have come back, answered or not: a host that never
  // answers ends the wait too, rather than leaving a line that says Loading forever.
  const [settled, setSettled] = useState(false)
  // A read asked for now rather than at the poll's next beat: the one a row hands back after a
  // change, and the beat a clone is watched on. The bar holds no refresh of its own.
  const refresh = useCallback(() => setTick((n) => n + 1), [])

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
  // The words the reader typed: the foot's field on a phone, the bar's from the laptop width up
  // (ADR 0145, one field in one place), narrowing the band either way.
  const [query, setQuery] = useState("")
  const wide = useXLarge()
  // The pill this device keeps for this list, read against the two pills the list actually holds.
  const filter = useChatFilter(PROJECTS_PATH, PROJECT_FILTERS)

  usePoll(refresh, streaming ? SAFETY_MS : LIST_MS, [], { immediate: false })

  const all = useMemo(
    () => (profiles ? orderProjects(rowsOf(profiles, lists)) : []),
    [profiles, lists],
  )
  // One flat band, narrowed by the pill first and then by the words: the pill's rows are what a search
  // finds in, so a word can never reach a project the reader put away.
  const kept = filterProjectRows(all, filter)
  const shown = projectList(kept, query)
  // Show all is the one press that undoes both narrowings: the words and the pill, so a miss never
  // leaves the reader one press from the rows the words hid.
  const showAll = () => {
    setQuery("")
    void saveChatFilter(PROJECTS_PATH, "all").catch(quietly("Saving the filter"))
  }
  const cloning = all.some((row) => makingProject(row.project))
  usePoll(() => setTick((n) => n + 1), HOST_WORK_MS, [], {
    active: Boolean(cloning && !streaming),
    immediate: false,
    onShow: false,
  })

  // Read as the screen opens, when a server says its projects changed, and on the list's own beat.
  // The store draws the answer, so a host that doesn't answer leaves the rows where they were. The
  // rows' own words ("2h ago") are read from the moment the read settled.
  //
  // Keyed by the connections and not by the array above: a live query hands back a new array on every
  // write to the bots table — sync rewrites profile rows often — and only a change to what is fetched
  // should fetch again.
  const serversKey = servers.map((server) => connectionKey(server)).join("\n")
  useEffect(() => {
    if (!servers.length) return
    let live = true
    void syncProjects(servers).then(() => {
      if (!live) return
      setNow(Date.now())
      setSettled(true)
    })
    return () => {
      live = false
    }
    // `servers` is read here, but `serversKey` is what it is read for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serversKey, tick, changes])

  // A bot can make a project where its connection answered that its plugin has them — there are no
  // per-bot results left to read that from — which is what the foot's circle is offered on.
  const withPlugin = (profiles ?? []).filter(
    (profile) => Boolean(profile.apiKey) && features[connectionKey(profile)] === "yes",
  )
  const [creating, setCreating] = useState(false)

  // The detail pane opens the one opened last, else the top one; it waits for the first list.
  // Everything that opens counts — an archived project's page too, since its row is still one the
  // reader can tap — and only one still cloning has none.
  const keys =
    profiles && lists.size > 0
      ? all
          .filter((row) => row.project.status !== "cloning")
          .map((row) => `${row.profile.id}/${row.project.id}`)
      : undefined
  const joined = keys?.join("\n")
  useEffect(() => {
    openable.set(joined === undefined ? undefined : joined ? joined.split("\n") : [])
  }, [joined])
  useEffect(() => newProjectAsked.subscribe(() => setCreating(true)), [])

  // "Loading" is only the truth while the screen has a server to read, the read hasn't settled and no
  // list is held at all; once it has settled, an empty band is a fact (or, with no list, nothing to
  // say) rather than a spinner that never stops.
  const waiting = servers.length > 0 && !settled && lists.size === 0

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <ChatHeader
        pinned
        heading
        showBot={false}
        title="Projects"
        // The pills stand pinned under the bar, as Code's list draws them: All, and the one pill that
        // reaches what the reader put away — with the search above them from the laptop width up,
        // where the bar has the room for a field (ADR 0145).
        below={
          <div className="flex flex-col gap-2">
            {wide && (
              <SearchField
                id={CHATS_SEARCH_FIELD_ID}
                value={query}
                onChange={setQuery}
                label="Search projects"
              />
            )}
            <ChipRow label="Filter projects">
              {PROJECT_FILTERS.map(({ key, label }) => (
                <Chip
                  key={key}
                  active={filter === key}
                  onClick={() =>
                    void saveChatFilter(PROJECTS_PATH, key).catch(quietly("Saving the filter"))
                  }
                >
                  {label}
                </Chip>
              ))}
            </ChipRow>
          </div>
        }
      />

      <div
        className={cn(PAGE_BODY, "flex flex-col gap-4 pb-[max(2rem,env(safe-area-inset-bottom))]")}
      >
        {waiting ? (
          <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
            <Spinner className="size-4" /> Loading projects…
          </p>
        ) : shown.length > 0 ? (
          <ul data-slot="project-rows" className="flex flex-col">
            {shown.map((row) => (
              <li key={row.key}>
                <ProjectRowItem row={row} now={now} pane={pane} onChanged={refresh} />
              </li>
            ))}
          </ul>
        ) : kept.length === 0 ? (
          // The pill is what keeps nothing: the band is empty whatever the words say, so the pill's
          // own sentence is the truth and no search can be blamed for it.
          lists.size > 0 && (
            <p className="px-1 text-sm text-muted-foreground">{emptyProjects(filter)}</p>
          )
        ) : (
          // The band held rows and the words hid them all: Show all undoes both narrowings at once.
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">No projects match.</p>
            <Button variant="outline" className="h-11 rounded-full" onClick={showAll}>
              Show all
            </Button>
          </div>
        )}
      </div>

      {/* The list's foot: the search below a laptop's width, and the one circle that starts a project
          where a bot's connection advertises projects — so a foot with a search and no circle draws
          its own close. */}
      <ListFoot
        searchable={!wide}
        query={query}
        onQueryChange={setQuery}
        searchLabel="Search projects"
        onNew={withPlugin.length > 0 ? () => setCreating(true) : undefined}
        newLabel="New project"
      />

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
