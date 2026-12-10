/**
 * Design mock, not a screen: three ways Home could group its agents by the host that serves them.
 * Static rows through Home's own `AgentRow` and `ItemGroup`, so the shapes are the tree's; nothing
 * here is wired to a device or a host.
 */
import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState, type ReactNode } from "react"
import { ChevronDownIcon, ServerIcon } from "lucide-react"
import { MemoryRouter } from "react-router"

import { ChatHeader } from "@/components/chat/chat-header"
import { Chip, ChipRow } from "@/components/chip"
import { AgentRow } from "@/components/home/rows"
import { GroupHeading, ItemGroup, RowList } from "@/components/item-list"
import type { BotListRow } from "@/lib/chat-list"
import type { HomeAgent } from "@/lib/home-tree"
import { PAGE_BODY } from "@/lib/layout"
import { cn } from "@/lib/utils"
import { bot } from "./device"

const MIN = 60_000
const now = Date.now()

interface MockAgent extends HomeAgent {
  host: string
}

function agent(
  id: string,
  name: string,
  botId: string,
  host: string,
  { projects = 0, threads = [] as string[], unread = 0, ago = 10 } = {},
): MockAgent {
  const profile = bot({ id, name, botId })
  return {
    host,
    bot: profile,
    label: name,
    waiting: 0,
    unread,
    latest: { updatedAt: now - ago * MIN },
    projects: Array.from({ length: projects }, (_, n) => ({
      key: `${id}/p${n}`,
      project: { id: `p${n}`, name: `project-${n}` } as never,
      sessions: [],
    })),
    threads: threads.map(
      (title, n) =>
        ({
          id: `${id}-t${n}`,
          title,
          at: now - (n + 1) * 37 * MIN,
          bot: profile,
          botLabel: name,
        }) as unknown as BotListRow,
    ),
  }
}

const HOME = "mac-mini.local"
const VPS = "hetzner-vps"

const SEVERAL: MockAgent[] = [
  agent("cubby", "Cubby", "bubble", HOME, {
    projects: 2,
    threads: ["Plan the migration", "Tidy the changelog", "Why is the build red?"],
    unread: 2,
    ago: 3,
  }),
  agent("scout", "Scout", "pixel", HOME, { projects: 1, threads: ["Draft the launch post"] }),
  agent("crumb", "Crumb", "crumb", VPS, {
    threads: ["Nightly backup check", "Price watch"],
    ago: 40,
  }),
  agent("byte", "Byte", "byte", VPS, { projects: 3, threads: ["Fix the deploy"], unread: 1 }),
  agent("pip", "Pip", "pip", VPS, { ago: 600 }),
]
const ONE_HOST = SEVERAL.filter((a) => a.host === HOME)

const hostsOf = (agents: MockAgent[]) => [...new Set(agents.map((a) => a.host))].sort()
const clocks = { now, readPoint: () => undefined }

/** One agent row, folded, with nothing selected: what every option draws per bot. */
function Agent({ a, open, onToggle }: { a: MockAgent; open?: boolean; onToggle?: () => void }) {
  return (
    <AgentRow
      agent={a}
      open={Boolean(open)}
      onToggle={onToggle ?? (() => {})}
      clocks={clocks}
      projectOpen={() => false}
      onProject={() => {}}
    />
  )
}

function Frame({ children, top }: { children: ReactNode; top?: ReactNode }) {
  return (
    <MemoryRouter>
      <div
        className="mx-auto flex h-[760px] w-[390px] flex-col overflow-hidden bg-background"
        data-mock="frame"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <ChatHeader pinned heading title="Home" />
          {top}
          <div className={cn(PAGE_BODY, "flex flex-col gap-5 pt-2 pb-8")}>{children}</div>
        </div>
      </div>
    </MemoryRouter>
  )
}

/** A: one heading per host where Home now says "Agents"; a single host keeps "Agents". */
function HostHeadings({ agents }: { agents: MockAgent[] }) {
  const hosts = hostsOf(agents)
  return (
    <Frame>
      {hosts.length < 2 ? (
        <ItemGroup group={{ label: "Agents", items: agents }}>
          {agents.map((a) => (
            <Agent key={a.bot.id} a={a} />
          ))}
        </ItemGroup>
      ) : (
        hosts.map((host) => {
          const mine = agents.filter((a) => a.host === host)
          return (
            <ItemGroup key={host} group={{ label: host, items: mine }}>
              {mine.map((a) => (
                <Agent key={a.bot.id} a={a} />
              ))}
            </ItemGroup>
          )
        })
      )}
    </Frame>
  )
}

/** B: a host is a fold row one level above its agents, under the one "Agents" heading. */
function HostFolds({ agents }: { agents: MockAgent[] }) {
  const hosts = hostsOf(agents)
  const [shut, setShut] = useState<string[]>([VPS])
  if (hosts.length < 2) return <HostHeadings agents={agents} />
  return (
    <Frame>
      <section className="flex flex-col gap-1">
        <GroupHeading label="Agents" count={agents.length} />
        <RowList>
          {hosts.map((host) => {
            const mine = agents.filter((a) => a.host === host)
            const open = !shut.includes(host)
            const unread = mine.reduce((n, a) => n + a.unread, 0)
            return (
              <li key={host}>
                <div
                  data-list-row
                  className={cn(
                    "-mx-2 flex min-h-13.5 w-[calc(100%+1rem)] items-center gap-1 rounded-2xl px-2 py-1.75 hover:bg-muted/60",
                    open && "bg-muted hover:bg-muted",
                  )}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                    <ServerIcon className="size-5 text-muted-foreground" />
                  </span>
                  <span className="ml-2 min-w-0 flex-1">
                    <span className="block truncate font-medium">{host}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {mine.length} Agents
                    </span>
                  </span>
                  {unread > 0 && (
                    <span className="text-xs font-medium text-info tabular-nums">{unread}</span>
                  )}
                  <button
                    type="button"
                    className="flex size-11 items-center justify-center rounded-2xl text-muted-foreground"
                    onClick={() =>
                      setShut((s) => (open ? [...s, host] : s.filter((h) => h !== host)))
                    }
                  >
                    <ChevronDownIcon className={cn("size-5", open && "rotate-180")} />
                  </button>
                </div>
                {open && (
                  <RowList className="pt-0.5 pb-1.5">
                    {mine.map((a) => (
                      <Agent key={a.bot.id} a={a} />
                    ))}
                  </RowList>
                )}
              </li>
            )
          })}
        </RowList>
      </section>
    </Frame>
  )
}

/** C: one flat "Agents" list as today, with a host filter strip that shows only at 2+ hosts. */
function HostFilter({ agents }: { agents: MockAgent[] }) {
  const hosts = hostsOf(agents)
  const [pick, setPick] = useState<string | null>(null)
  const shown = pick ? agents.filter((a) => a.host === pick) : agents
  const strip =
    hosts.length < 2 ? undefined : (
      <div className={cn(PAGE_BODY, "pt-1")}>
        <ChipRow label="Hosts">
          <Chip active={pick === null} onClick={() => setPick(null)}>
            All hosts
          </Chip>
          {hosts.map((host) => (
            <Chip key={host} active={pick === host} onClick={() => setPick(host)}>
              {host}
            </Chip>
          ))}
        </ChipRow>
      </div>
    )
  return (
    <Frame top={strip}>
      <ItemGroup group={{ label: "Agents", items: shown }}>
        {shown.map((a) => (
          <Agent key={a.bot.id} a={a} />
        ))}
      </ItemGroup>
    </Frame>
  )
}

const meta = {
  title: "Design/Home by host",
  parameters: { layout: "fullscreen" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const AHeadingsSeveral: Story = { render: () => <HostHeadings agents={SEVERAL} /> }
export const BFoldsSeveral: Story = { render: () => <HostFolds agents={SEVERAL} /> }
export const CFilterSeveral: Story = { render: () => <HostFilter agents={SEVERAL} /> }
export const OneHost: Story = { render: () => <HostHeadings agents={ONE_HOST} /> }
