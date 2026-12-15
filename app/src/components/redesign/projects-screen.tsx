/**
 * Projects, as the Behind the scenes board draws it. The home is a gallery that says which projects
 * need you; opening one shows a single board, from what needs you to what's done, with work from
 * meetings and GitHub waiting in To do. The box at the foot starts a session in the project.
 *
 * `start` is the board's moment and `device` its size: a phone stacks the lanes behind chips, a
 * tablet or desktop sets them side by side.
 */
import {
  ArchiveIcon,
  ChartColumnIcon,
  CheckIcon,
  EllipsisIcon,
  FileTextIcon,
  GitBranchIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { useState } from "react"

import { cn } from "@/lib/utils"
import { BOTS } from "./bots"
import { CoinFace } from "./coin-face"
import {
  AskBox,
  BACKSTAGE_LINES,
  BackButton,
  BackstageSheet,
  BackstageShell,
  HomeTitle,
  INPUT,
  PhoneTop,
  SheetField,
} from "./backstage"
import type { Device } from "./device-frame"
import { Toast } from "./phone-hub"
import {
  LaneCard,
  LaneColumn,
  LaneSwitch,
  MadeTile,
  NewProjectCard,
  ProjectCard,
  RepoChip,
} from "./project-parts"
import {
  ARCHIVED,
  DONE_THIS_WEEK,
  FILE_GROUPS,
  GOTS_BOARD,
  HOME_ORDER,
  LANES,
  MADE_LATELY,
  PROJECTS_ON_HOST,
  REPO_PICKS,
  SHELVES,
  USAGE,
  type Lane,
  type LaneCardData,
  type Project,
} from "./projects-data"
import { FilterChips, LeadLine, LetterCoin } from "./work-marks"

export type ProjectsStart =
  | "home"
  | "project"
  | "todo"
  | "new"
  | "merged"
  | "started"
  | "files"
  | "cloning"
  | "menu"
  | "usage"
  | "empty"
  | "super"

type Sheet = "" | "new" | "edit" | "files" | "usage"

const hermes = BOTS[0]
const ON_BOARD: ProjectsStart[] = ["project", "todo", "merged", "started", "files", "menu", "usage"]

/** Who worked on each card last, for a super agent's faces. */
const CARD_FACE: Record<string, string> = {
  drawer: "hermes",
  sync: "scout",
  roster: "hermes",
  storybook: "courier",
  faces: "hermes",
}

const CLONING: Project = {
  id: "clone",
  name: "Smart garden",
  goal: "Sensors and watering for the garden",
  hue: 130,
  lobes: 6,
  phase: 0.45,
  repos: [
    ["gotsfather/smart-garden", "main"],
    ["gotsfather/garden-sensors", "main"],
  ],
  who: "hermes",
  last: "",
}

export function ProjectsScreen({
  start = "home",
  device = "desktop",
}: {
  start?: ProjectsStart
  device?: Device
}) {
  const phone = device === "phone"
  const superAgent = start === "super"
  const [onBoard, setOnBoard] = useState(ON_BOARD.includes(start))
  const [sheet, setSheet] = useState<Sheet>(
    start === "new" || start === "files" || start === "usage" ? start : "",
  )
  const [menu, setMenu] = useState(start === "menu")
  const [filter, setFilter] = useState<"all" | "archived">("all")
  const [lane, setLane] = useState<Lane | "all">(start === "todo" ? "todo" : "all")
  const [merged, setMerged] = useState(start === "merged")
  const [started, setStarted] = useState<{ title: string; from: string }[]>(
    start === "started" ? [{ title: "Dark mode for Canvas", from: "#231" }] : [],
  )
  const [took, setTook] = useState<string[]>(start === "started" ? ["i231"] : [])
  const [ticked, setTicked] = useState<string[]>([])
  const [byItself, setByItself] = useState(false)
  const [pinned, setPinned] = useState(true)
  const [text, setText] = useState("")
  const [toast, setToast] = useState("")

  const say = (t: string) => setToast(t)

  const todo = GOTS_BOARD.todo.filter((c) => !took.includes(c.id))
  const needs = GOTS_BOARD.needs.filter((c) => !(merged && c.id === "roster"))
  const working: LaneCardData[] = [
    ...started.map((s, i) => ({
      id: `started-${i}`,
      title: s.title,
      sub: s.from ? `Just started · from ${s.from}` : "Just started",
      tone: "green" as const,
      spin: true,
    })),
    ...GOTS_BOARD.working,
  ]
  const done: LaneCardData[] = [
    ...(merged ? [{ id: "roster-done", title: "Roster on tablet", sub: "Merged #212 just now" }] : []),
    ...GOTS_BOARD.done,
  ]
  const cards: Record<Lane, LaneCardData[]> = { needs, working, todo, done }
  const count = (k: Lane) => (k === "done" ? DONE_THIS_WEEK + (merged ? 1 : 0) : cards[k].length)

  const act = (card: LaneCardData, a: string) => {
    if (a === "Merge") {
      setMerged(true)
      say("Merged #212. The session closes by itself.")
    } else if (a === "Start") {
      setTook([...took, card.id])
      setStarted([{ title: card.title, from: card.source?.t.split(" ")[0] ?? "" }, ...started])
      say("Started a session with this as its first message")
    } else say(`Opens ${card.title}`)
  }

  const home = (
    <ProjectsHome
      device={device}
      start={start}
      filter={filter}
      onFilter={setFilter}
      pinned={pinned}
      onOpen={() => setOnBoard(true)}
      onNew={() => setSheet("new")}
      onSay={say}
    />
  )

  const board = (
    <div className={cn("flex flex-col", phone ? "gap-4 px-4" : "h-full gap-5 px-7 pt-5")}>
      <div className={cn("flex items-center", phone && "pt-2")}>
        <BackButton to="Projects" wide={!phone} onClick={() => setOnBoard(false)} />
        <span className="flex-1" />
        <button
          type="button"
          aria-label="Project options"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
          className="inline-flex size-11 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <EllipsisIcon aria-hidden className="size-5" />
        </button>
      </div>
      <div className={cn("flex gap-4", phone ? "flex-col" : "items-end justify-between")}>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            aria-label="Edit Gots app"
            onClick={() => setSheet("edit")}
            className="-m-1 flex items-center gap-3 rounded-2xl p-1 text-left hover:bg-accent"
          >
            <LetterCoin hue={150} lobes={7} phase={0.2} letter="G" size={phone ? 48 : 52} />
            <span>
              <span className={cn("block font-semibold", phone ? "text-[28px]" : "text-[30px]")}>
                Gots app
              </span>
              <span className="block text-muted-foreground">The Gots app and its Hermes plugin</span>
            </span>
          </button>
          <div className="flex flex-wrap gap-2">
            <RepoChip repo="gotsfather/hermesgots" branch="main" />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="flex items-center justify-between gap-6 text-sm">
            <span className="font-semibold">Made lately</span>
            <button
              type="button"
              onClick={() => setSheet("files")}
              className="font-medium text-info hover:underline"
            >
              All 7 files
            </button>
          </span>
          <div className="flex gap-2.5">
            {MADE_LATELY.map((m) => (
              <MadeTile key={m.t} name={m.t} image={m.image} width={phone ? 114 : 100} />
            ))}
          </div>
        </div>
      </div>
      {phone && (
        <FilterChips
          label="Lanes"
          value={lane}
          onChange={setLane}
          items={[
            { key: "all" as const, name: "All" },
            ...LANES.map((l) => ({ key: l.key, name: l.name, count: count(l.key), dot: l.dot })),
          ]}
        />
      )}
      <div
        className={cn(
          phone ? "flex flex-col gap-3 pb-4" : "grid min-h-0 flex-1 grid-cols-4 gap-3 pb-2",
        )}
      >
        {LANES.filter((l) => !phone || lane === "all" || l.key === lane).map((l) => (
          <LaneColumn
            key={l.key}
            name={l.name}
            dot={l.dot}
            tone={l.tone}
            count={count(l.key)}
            scroll={!phone}
            empty={cards[l.key].length ? undefined : l.empty}
            head={
              l.key === "todo" ? (
                <LaneSwitch
                  title="Pick up GitHub issues by itself"
                  sub={byItself ? "On · up to 2 at a time" : "Off · you start each one"}
                  on={byItself}
                  onChange={setByItself}
                />
              ) : undefined
            }
            more={
              l.key === "done" ? (
                <button
                  type="button"
                  className="h-11 rounded-full text-sm font-medium text-muted-foreground hover:bg-accent"
                >
                  Show {count("done") - done.length} more
                </button>
              ) : undefined
            }
          >
            {cards[l.key].map((c) => (
              <LaneCard
                key={c.id}
                card={c}
                ticked={ticked.includes(c.id)}
                fresh={c.id.startsWith("started") || c.id === "roster-done"}
                face={superAgent ? CARD_FACE[c.id] : undefined}
                onTick={() => {
                  const on = ticked.includes(c.id)
                  setTicked(on ? ticked.filter((x) => x !== c.id) : [...ticked, c.id])
                  if (!on) say("Ticked off on this device only. Keeping it needs plugin work.")
                }}
                onAct={(a) => act(c, a)}
              />
            ))}
          </LaneColumn>
        ))}
      </div>
    </div>
  )

  const over = (
    <>
      {menu && onBoard && (
        <ProjectMenu
          device={device}
          pinned={pinned}
          onClose={() => setMenu(false)}
          onPick={(t) => {
            setMenu(false)
            if (t === "Usage") setSheet("usage")
            else if (t === "Edit") setSheet("edit")
            else if (t === "Pin" || t === "Unpin") {
              setPinned(!pinned)
              say(pinned ? "Unpinned" : "Pinned to the front")
            } else if (t === "Archive") say("Archived. It waits under Archived.")
            else say("Asks first: “Delete this project?”")
          }}
        />
      )}
      {sheet === "new" && <NewProjectSheet device={device} onClose={() => setSheet("")} />}
      {sheet === "edit" && <EditProjectSheet device={device} onClose={() => setSheet("")} />}
      {sheet === "files" && <FilesSheet device={device} onClose={() => setSheet("")} />}
      {sheet === "usage" && <UsageSheet device={device} onClose={() => setSheet("")} />}
      {toast && <Toast>{toast}</Toast>}
    </>
  )

  return (
    <BackstageShell
      device={device}
      current="projects"
      bot={hermes}
      superAgent={superAgent}
      lines={{
        ...BACKSTAGE_LINES,
        code: { line: `${3 + started.length} working`, tone: "green" },
      }}
      foot={
        onBoard ? (
          <AskBox
            device={device}
            label="Ask Hermes to work on Gots app"
            value={text}
            onChange={setText}
            onSend={() => {
              setStarted([{ title: text.trim(), from: "" }, ...started])
              setText("")
              say("Started a session in Gots app")
            }}
          />
        ) : phone && start !== "empty" ? (
          <div className="flex justify-end px-4 pb-6">
            <button
              type="button"
              onClick={() => setSheet("new")}
              className="inline-flex h-14 items-center gap-2 rounded-full bg-foreground px-5 font-semibold text-background shadow-lg"
            >
              <PlusIcon aria-hidden className="size-5" />
              New project
            </button>
          </div>
        ) : undefined
      }
      over={over}
    >
      {onBoard ? board : home}
    </BackstageShell>
  )
}

function ProjectsHome({
  device,
  start,
  filter,
  onFilter,
  pinned,
  onOpen,
  onNew,
  onSay,
}: {
  device: Device
  start: ProjectsStart
  filter: "all" | "archived"
  onFilter: (f: "all" | "archived") => void
  pinned: boolean
  onOpen: () => void
  onNew: () => void
  onSay: (t: string) => void
}) {
  const phone = device === "phone"
  const superAgent = start === "super"
  const empty = start === "empty"
  const [clone, setClone] = useState(start === "cloning")
  const cols = phone ? "grid-cols-1" : device === "tablet" ? "grid-cols-2" : "grid-cols-3"
  const order = pinned ? HOME_ORDER : ["website", "gots", ...HOME_ORDER.slice(2)]
  const ids = filter === "archived" ? ARCHIVED : order
  const card = (id: string) => (
    <ProjectCard
      key={id}
      project={PROJECTS_ON_HOST[id]}
      pinned={id === "gots" && pinned && !superAgent}
      face={superAgent}
      onOpen={id === "gots" ? onOpen : () => onSay(`Opens ${PROJECTS_ON_HOST[id].name}`)}
    />
  )
  return (
    <div className={cn("flex flex-col gap-5", phone ? "px-4 pb-6" : "px-7 pt-7 pb-8")}>
      {phone && <PhoneTop search="Search projects" />}
      <HomeTitle device={device} title={superAgent ? "Everyone’s projects" : "Projects"}>
        <LeadLine
          parts={
            empty
              ? [{ t: "Nothing here yet." }]
              : filter === "archived"
                ? [{ t: "2 projects put away. Open one to bring it back." }]
                : [
                    { t: "2 projects need you", tone: "info" },
                    { t: ", " },
                    { t: `${superAgent ? 4 : 3} sessions working`, tone: "green" },
                    { t: " and 7 things to do." },
                  ]
          }
        />
        {!empty && (
          <p className="text-sm text-muted-foreground">
            {superAgent
              ? "Every host, with the bot that worked there last"
              : "On Home server · Scout and Atlas see these too"}
          </p>
        )}
      </HomeTitle>
      {!superAgent && !empty && (
        <FilterChips
          label="Which projects"
          value={filter}
          onChange={onFilter}
          items={[
            { key: "all" as const, name: "All", count: clone ? 6 : 5 },
            { key: "archived" as const, name: "Archived", count: 2 },
          ]}
        />
      )}
      {empty ? (
        <div className="mx-auto flex max-w-md flex-col items-center gap-3 pt-16 text-center">
          <h2 className="text-xl font-semibold">Give Hermes something to build</h2>
          <p className="text-pretty text-muted-foreground">
            A project is a folder or a GitHub repository Hermes works in. Make one, then ask for
            changes the way you’d ask a person. You’ll see what it’s doing, what needs you and
            what’s done, all on one board.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-2 h-12 rounded-full bg-foreground px-6 font-semibold text-background"
          >
            Make the first project
          </button>
        </div>
      ) : superAgent ? (
        SHELVES.map((sh) => (
          <section key={sh.name} aria-label={sh.name} className="flex flex-col gap-3">
            <h2 className="flex items-baseline gap-2 text-[15px] font-semibold">
              {sh.name}
              <span className="text-sm font-normal text-muted-foreground">{sh.note}</span>
            </h2>
            <div className={cn("grid gap-3", cols)}>{sh.ids.map(card)}</div>
          </section>
        ))
      ) : (
        <div className={cn("grid gap-3", cols)}>
          {ids.slice(0, filter === "all" ? 3 : ids.length).map(card)}
          {clone && filter === "all" && (
            <ProjectCard
              project={CLONING}
              cloning={{ part: 25, words: "Cloning 1 of 2 repositories" }}
              onOpen={() => onSay("Still cloning. It opens once its repositories are in.")}
              onCancel={() => {
                setClone(false)
                onSay("Stopped making Smart garden")
              }}
            />
          )}
          {filter === "all" && ids.slice(3).map(card)}
          {!phone && filter === "all" && <NewProjectCard onClick={onNew} />}
        </div>
      )}
    </div>
  )
}

const MENU_ROWS = [
  { t: "Usage", icon: ChartColumnIcon },
  { t: "Edit", icon: PencilIcon },
  { t: "Pin", icon: PinIcon },
  { t: "Archive", icon: ArchiveIcon },
  { t: "Delete", icon: Trash2Icon, danger: true },
]

/** Today's … menu: Usage, Edit, Pin or Unpin, Archive and Delete, which still asks first. */
function ProjectMenu({
  device,
  pinned,
  onClose,
  onPick,
}: {
  device: Device
  pinned: boolean
  onClose: () => void
  onPick: (t: string) => void
}) {
  const left = device === "desktop" ? 320 : device === "tablet" ? 80 : 0
  return (
    <>
      <button
        type="button"
        aria-label="Close the menu"
        onClick={onClose}
        className="absolute inset-0 z-20 cursor-default"
        style={{ left }}
      />
      <div
        role="menu"
        aria-label="Project options"
        className="absolute top-[68px] right-7 z-30 flex w-56 flex-col rounded-2xl bg-popover p-1.5 shadow-xl ring-1 ring-border"
      >
        {MENU_ROWS.map((m) => {
          const t = m.t === "Pin" && pinned ? "Unpin" : m.t
          return (
            <button
              key={m.t}
              type="button"
              role="menuitem"
              onClick={() => onPick(t)}
              className={cn(
                "flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-accent",
                m.danger && "text-destructive-ink",
              )}
            >
              <m.icon aria-hidden className="size-4" />
              {t}
            </button>
          )
        })}
      </div>
    </>
  )
}

/** Today's New project: the bot, a name, what it's for and repositories from your GitHub. */
function NewProjectSheet({ device, onClose }: { device: Device; onClose: () => void }) {
  const [picked, setPicked] = useState<string[]>([])
  return (
    <BackstageSheet device={device} title="New project" onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Bot</span>
        <div className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5">
          <CoinFace coin={hermes} size={32} />
          <span>
            <span className="block text-sm font-semibold">Hermes</span>
            <span className="block text-xs text-muted-foreground">
              Home server · Scout and Atlas will see it too
            </span>
          </span>
        </div>
      </div>
      <SheetField label="Name">
        <input className={INPUT} placeholder="Smart garden" />
      </SheetField>
      <SheetField label="What it’s for" note="(optional)">
        <input className={INPUT} placeholder="One line, so Hermes knows the aim" />
      </SheetField>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Repositories <span className="font-normal text-muted-foreground">(optional)</span>
        </span>
        {picked.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {picked.map((r) => (
              <button
                key={r}
                type="button"
                aria-label={`Remove ${r}`}
                onClick={() => setPicked(picked.filter((x) => x !== r))}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted px-3 font-mono text-xs"
              >
                {r}
                <XIcon aria-hidden className="size-3.5" />
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-col rounded-2xl ring-1 ring-border">
          <span className="flex h-11 items-center gap-2 border-b border-border px-3 text-sm text-muted-foreground">
            <SearchIcon aria-hidden className="size-4" />
            Search gotsfather’s repositories
          </span>
          {REPO_PICKS.map((r) => {
            const has = picked.includes(r)
            return (
              <button
                key={r}
                type="button"
                aria-pressed={has}
                onClick={() => setPicked(has ? picked.filter((x) => x !== r) : [...picked, r])}
                className="flex h-11 items-center justify-between px-3 text-left font-mono text-sm hover:bg-accent"
              >
                {r}
                {has ? (
                  <CheckIcon aria-hidden className="size-4 text-primary" />
                ) : (
                  <PlusIcon aria-hidden className="size-4 text-muted-foreground" />
                )}
              </button>
            )
          })}
        </div>
      </div>
      <button
        type="button"
        className="h-12 rounded-full bg-foreground font-semibold text-background"
      >
        Create project
      </button>
    </BackstageSheet>
  )
}

function EditProjectSheet({ device, onClose }: { device: Device; onClose: () => void }) {
  return (
    <BackstageSheet device={device} title="Edit project" onClose={onClose}>
      <SheetField label="Name">
        <input className={INPUT} defaultValue="Gots app" />
      </SheetField>
      <SheetField label="What it’s for">
        <input className={INPUT} defaultValue="The Gots app and its Hermes plugin" />
      </SheetField>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">What Hermes works in</span>
        <div className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5">
          <GitBranchIcon aria-hidden className="size-4 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-sm">gotsfather/hermesgots</span>
            <span className="block text-xs text-muted-foreground">Starts from main</span>
          </span>
          <button
            type="button"
            aria-label="Remove gotsfather/hermesgots"
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
          >
            <XIcon aria-hidden className="size-4" />
          </button>
        </div>
        <button
          type="button"
          className="flex h-11 items-center gap-2 rounded-2xl px-3 text-sm font-medium hover:bg-accent"
        >
          <PlusIcon aria-hidden className="size-4" />
          Add a repository
        </button>
      </div>
      <button
        type="button"
        className="h-12 rounded-full bg-foreground font-semibold text-background"
      >
        Save
      </button>
    </BackstageSheet>
  )
}

/** Today's Library, as a sheet: what Hermes filed, by piece of work. */
function FilesSheet({ device, onClose }: { device: Device; onClose: () => void }) {
  return (
    <BackstageSheet device={device} title="All files" sub="Gots app" onClose={onClose}>
      {FILE_GROUPS.map((g) => (
        <section key={g.name} aria-label={g.name} className="flex flex-col gap-1">
          <h3 className="flex justify-between text-sm">
            <span className="font-mono font-medium">{g.name}</span>
            <span className="text-muted-foreground">
              {g.rows.length} {g.rows.length === 1 ? "file" : "files"}
            </span>
          </h3>
          {g.rows.map(([t, sub, image]) => (
            <button
              key={t}
              type="button"
              className="flex min-h-12 items-center gap-3 rounded-xl px-1 text-left hover:bg-accent"
            >
              <span
                aria-hidden
                className={cn(
                  "inline-flex size-10 shrink-0 items-center justify-center rounded-lg",
                  image ? "bg-linear-to-br from-primary/25 to-info/30" : "bg-muted",
                )}
              >
                {!image && <FileTextIcon className="size-4 text-muted-foreground" />}
              </span>
              <span>
                <span className="block text-sm font-medium">{t}</span>
                <span className="block text-xs text-muted-foreground">{sub}</span>
              </span>
            </button>
          ))}
        </section>
      ))}
      <p className="text-sm text-muted-foreground">
        What Hermes made while it worked, filed by piece of work. Code changes stay in their pull
        requests.
      </p>
    </BackstageSheet>
  )
}

/** Today's Usage: totals, where the tokens went, and the costliest sessions. */
function UsageSheet({ device, onClose }: { device: Device; onClose: () => void }) {
  return (
    <BackstageSheet device={device} title="Usage" sub="Gots app" onClose={onClose}>
      <div className="grid grid-cols-3 gap-2">
        {USAGE.stats.map(([v, t]) => (
          <div key={t} className="rounded-2xl bg-muted p-3">
            <span className="block text-xl font-semibold tabular-nums">{v}</span>
            <span className="block text-xs text-muted-foreground">{t}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Where the tokens went</span>
        <div className="flex h-3 overflow-hidden rounded-full">
          {USAGE.kinds.map(([t, v, c]) => (
            <span key={t} className={c} style={{ width: `${v}%` }} />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {USAGE.kinds.map(([t, v, c]) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2 rounded-full", c)} />
              {t} {v}%
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col">
        <span className="mb-1 text-sm font-semibold">Biggest sessions</span>
        {USAGE.biggest.map(([t, v]) => (
          <div key={t} className="flex h-10 items-center justify-between text-sm">
            <span>{t}</span>
            <span className="tabular-nums">{v}</span>
          </div>
        ))}
      </div>
    </BackstageSheet>
  )
}

