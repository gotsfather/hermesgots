/**
 * Home: the app's tree of rooms, agents and their work (ADR 0236).
 *
 * A **Rooms** section stands above an **Agents** one, each drawn only when it holds something. An
 * agent's row opens its Main; the arrow at its end unfolds it into its projects, alphabetical, and
 * then its chats by recent activity. A project's row opens the project; its own arrow unfolds the
 * open sessions it holds. Search narrows the whole tree and opens the branches it matched in, without
 * writing over the set the reader arranged.
 */
import { useLiveQuery } from "dexie-react-hooks"
import { MessageCircleIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router"

import { BotChooser } from "@/components/chat/bot-picker"
import { BotChatRow } from "@/components/chat/bot-chat-row"
import { ChatHeader } from "@/components/chat/chat-header"
import { AgentRow } from "@/components/home/rows"
import { ItemGroup } from "@/components/item-list"
import { EmptyPane } from "@/components/empty-pane"
import { CHATS_SEARCH_FIELD_ID, ListFoot } from "@/components/list-foot"
import { SearchField } from "@/components/search-field"
import { useBotRows } from "@/lib/chat-rows"
import { useSessionRows } from "@/lib/code"
import { connectionKey, hostTargets } from "@/lib/connection"
import { listEnabledProfiles } from "@/lib/db"
import { homeTree, narrowHome } from "@/lib/home-tree"
import {
  isOpen,
  openBranch,
  readHomeOpen,
  toggleOpen,
  writeHomeOpen,
  type HomeOpen,
} from "@/lib/home-open"
import { PAGE_BODY } from "@/lib/layout"
import { useXLarge } from "@/lib/media"
import { setBackGuard } from "@/lib/native"
import { useNav } from "@/lib/nav"
import { rowsOf } from "@/lib/project-list"
import { useProjectsCopy } from "@/lib/projects"
import { useCanMakeRoom } from "@/lib/room"
import { useBotSort, useNow } from "@/lib/threads"
import { useBotLabels } from "@/lib/use-bot-labels"
import { useReadPoint } from "@/lib/read-point"
import { cn } from "@/lib/utils"
import type { FeaturePane } from "@/lib/pane"
import { useHomePane } from "@/lib/pane"
import { HOME_STATE } from "@/lib/home-open"

/** Home's own screen: the tree. At the split width it is the item lane beside `HomePane`. */
export function HomePage() {
  // The tree stands in the lane beside this screen, so the item lane asks for one rather than
  // drawing the list a second time.
  return useHomePane() ? (
    <EmptyPane icon={MessageCircleIcon} slot="home-pane-empty">
      Pick a chat
    </EmptyPane>
  ) : (
    <HomeList />
  )
}

/** The list kept on screen beside the screen Home opened (ADR 0236). */
export function HomePane({ pane: _pane }: { pane: FeaturePane }) {
  return <HomeList />
}

function HomeList() {
  const navigate = useNavigate()
  const { back } = useNav()
  const bots = useLiveQuery(async () => listEnabledProfiles(), [])
  // A bot's own Main is no chat row — the agent's row opens it — but the id is what that press
  // needs, and the rows read answers for every bot's at once.
  const answer = useBotRows(
    (bots ?? []).map((bot) => bot.id),
    "all",
  )
  // Code's read: every project session this device holds, and the projects it names them with.
  const sessions = useSessionRows()
  const labels = useBotLabels()
  const readPoint = useReadPoint()
  const [sort] = useBotSort()
  // The lane's open item: Home marks the row it holds, and a second press takes its place rather
  // than stacking another step behind it.
  const pane = useHomePane()
  const selectedId = pane?.selected
  // Home's own address is the list, not the item beside it: the first press steps off the tree, and
  // a second — with a row already beside it — takes that row's place, as every list's rows do.
  const { pathname } = useLocation()
  const replace = Boolean(pane?.open) && pathname !== "/"
  const now = useNow()
  const wide = useXLarge()
  const canMakeRoom = useCanMakeRoom()
  const [asking, setAsking] = useState(false)
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState<HomeOpen>(readHomeOpen)
  // The connections' project lists, kept on this device and filled by Code's own read: Home draws
  // every project a bot has, so the folder a bot would start work in is there before a session is.
  const connectionsKey = (bots ?? []).map((bot) => connectionKey(bot)).join("\n")
  const servers = useMemo(
    () =>
      hostTargets((bots ?? []).filter((bot) => bot.apiKey)).map(({ baseUrl, apiKey }) => ({
        baseUrl,
        apiKey,
      })),
    // `bots` is read here, but `connectionsKey` is what it is read for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connectionsKey],
  )
  const lists = useProjectsCopy(servers)
  const projects = useMemo(() => (bots ? rowsOf(bots, lists) : []), [bots, lists])
  const tree = useMemo(
    () =>
      homeTree({
        bots: bots ?? [],
        rows: answer?.rows ?? [],
        projects,
        sessions: sessions?.rows ?? [],
        labels,
        readPoint,
        sort,
      }),
    [bots, answer, projects, sessions, labels, readPoint, sort],
  )
  const searching = query.trim() !== ""
  const { tree: shown, reveal } = useMemo(() => narrowHome(tree, query), [tree, query])
  const mains = useMemo(
    () => new Map((answer?.mains ?? []).map((main) => [main.profileId, main.id])),
    [answer?.mains],
  )
  // Home is the app's first entry, so its back press is the app's own: a press with something behind
  // it steps back, and the one with nothing leaves.
  const step = useMemo(() => back(), [back])
  useEffect(() => setBackGuard(step), [step])
  const setBranch = (bucket: "agents" | "projects", id: string) =>
    setOpen((held) => {
      const next = toggleOpen(held, bucket, id)
      writeHomeOpen(next)
      return next
    })
  // A project's press unfolds it where the tree stands beside the project it opens, since the press
  // made room for the folder; at one pane it leaves the tree, so the arrow stays the way in. A search
  // is a look rather than an edit, so its reveal writes nothing (ADR 0236, ADR 0239).
  const unfold = (key: string) =>
    setOpen((held) => {
      if (searching) return held
      const next = openBranch(held, "projects", key)
      if (next !== held) writeHomeOpen(next)
      return next
    })
  const agentOpen = (id: string) =>
    searching ? reveal.agents.includes(id) : isOpen(open, "agents", id)
  const projectOpen = (key: string) =>
    searching ? reveal.projects.includes(key) : isOpen(open, "projects", key)
  // Nothing is drawn until every read has answered: an empty set would say "No agents yet." over a
  // device that holds them.
  if (!bots || !answer) return null
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <ChatHeader
          pinned
          heading
          title="Home"
          below={
            wide ? (
              <SearchField
                id={CHATS_SEARCH_FIELD_ID}
                value={query}
                onChange={setQuery}
                label="Search home"
              />
            ) : undefined
          }
        />
        <div
          className={cn(
            PAGE_BODY,
            "flex flex-col gap-5 pt-2 pb-[max(2rem,env(safe-area-inset-bottom))]",
          )}
        >
          {shown.rooms.length > 0 && (
            <ItemGroup
              group={{ label: "Rooms", items: shown.rooms }}
              listSlot="home-rooms"
              listClassName="gap-1"
            >
              {shown.rooms.map((row) => (
                <li key={row.id}>
                  <BotChatRow
                    row={row}
                    now={now}
                    readPoint={readPoint(row.id)}
                    selected={row.id === selectedId}
                    short
                    link={{ to: `/c/${row.id}`, state: HOME_STATE, replace }}
                  />
                </li>
              ))}
            </ItemGroup>
          )}
          {shown.agents.length > 0 && (
            <ItemGroup
              group={{ label: "Agents", items: shown.agents }}
              listSlot="home-agents"
              listClassName="gap-1"
            >
              {shown.agents.map((agent) => (
                <AgentRow
                  key={agent.bot.id}
                  agent={agent}
                  mainId={mains.get(agent.bot.id)}
                  open={agentOpen(agent.bot.id)}
                  onToggle={() => setBranch("agents", agent.bot.id)}
                  clocks={{ now, readPoint }}
                  projectOpen={projectOpen}
                  onProject={(key) => setBranch("projects", key)}
                  onUnfold={pane?.open ? unfold : undefined}
                  selected={Boolean(
                    mains.get(agent.bot.id) && mains.get(agent.bot.id) === selectedId,
                  )}
                  selectedId={selectedId}
                  replace={replace}
                />
              ))}
            </ItemGroup>
          )}
          {searching && shown.rooms.length === 0 && shown.agents.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">Nothing matches.</p>
          )}
          {!searching && shown.agents.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">No agents yet.</p>
          )}
        </div>
        <ListFoot
          canMakeRoom={canMakeRoom}
          searchable={!wide}
          query={query}
          onQueryChange={setQuery}
          onNewChat={() => navigate("/new", { state: HOME_STATE })}
          onNewRoom={() => setAsking(true)}
          searchLabel="Search home"
        />
      </div>
      <BotChooser
        open={asking}
        onOpenChange={setAsking}
        onPick={(bot) => {
          setAsking(false)
          navigate("/new-room", { state: { bot: bot.id, home: true } })
        }}
      />
    </>
  )
}
