/**
 * The Marketplace, as its spec draws it (`docs/specs/marketplace.md`): one page under a bot's profile
 * that adds skills, MCP servers and Hermes plugins to that bot, from skills.sh, Hermes's own catalogue
 * and the MCP Registry, with a server of your own beside them.
 */
import { CheckIcon } from "lucide-react"
import { useState } from "react"

import { botById } from "./bots"
import { HubScope } from "./hub-scope"
import { Toast } from "./hub"
import {
  CATEGORIES,
  HERMES_SERVERS,
  HERMES_SKILLS,
  PLUGINS,
  REFUSED_WORDS,
  REGISTRY,
  SCAN_FINDINGS,
  SCANNED,
  SKILL_SEARCH,
  SKILLS_SH,
  KIND_WORDS,
  type MarketItem,
  type MarketKind,
} from "./market-data"
import {
  CategoryPill,
  FormChoice,
  FormField,
  ItemSheetBody,
  KindTabs,
  MarketBar,
  MarketGroup,
  MarketRow,
  OwnServerRow,
  ScanBody,
  SheetButton,
} from "./market-parts"
import { Presence } from "./presence"
import { SearchField } from "./search-field"
import { BottomSheet, SheetHead } from "./sheets"
import { Skeleton } from "./skeleton"

export type MarketStart =
  | "skills"
  | "skill"
  | "search"
  | "scan"
  | "refused"
  | "added"
  | "mcp"
  | "server"
  | "needs"
  | "custom"
  | "nomatch"
  | "plugins"
  | "plugin"
  | "shelves"
  | "loading"
  | "nohost"

const hermes = botById("hermes")

const KIND_OF: Record<MarketStart, MarketKind> = {
  skills: "skills",
  skill: "skills",
  search: "skills",
  scan: "skills",
  refused: "skills",
  added: "skills",
  loading: "skills",
  nohost: "skills",
  mcp: "mcp",
  server: "mcp",
  needs: "mcp",
  custom: "mcp",
  nomatch: "mcp",
  plugins: "plugins",
  plugin: "plugins",
  shelves: "plugins",
}

type Sheet =
  | { kind: "item"; item: MarketItem }
  | { kind: "scan"; item: MarketItem; refused?: boolean }
  | { kind: "needs"; item: MarketItem }
  | { kind: "custom" }
  | { kind: "shelves" }

function firstSheet(start: MarketStart): Sheet | undefined {
  if (start === "skill") return { kind: "item", item: SKILLS_SH[1] }
  if (start === "scan") return { kind: "scan", item: SCANNED }
  if (start === "refused") return { kind: "scan", item: SCANNED, refused: true }
  if (start === "server") return { kind: "item", item: REGISTRY[0] }
  if (start === "needs") return { kind: "needs", item: REGISTRY[0] }
  if (start === "custom") return { kind: "custom" }
  if (start === "plugin") return { kind: "item", item: PLUGINS[1] }
  if (start === "shelves") return { kind: "shelves" }
  return undefined
}

export function MarketScreen({ start = "skills" }: { start?: MarketStart }) {
  const bot = hermes
  const [kind, setKind] = useState<MarketKind>(KIND_OF[start])
  const [query, setQuery] = useState(
    start === "search" ? "github" : start === "nomatch" ? "mainframe" : "",
  )
  const [sheet, setSheet] = useState<Sheet | undefined>(firstSheet(start))
  const [added, setAdded] = useState<string[]>(start === "added" ? [SKILLS_SH[0].id] : [])
  const [toast, setToast] = useState(start === "added" ? `Added to ${bot.name}` : "")
  const [category, setCategory] = useState("All")
  const close = () => setSheet(undefined)

  const mark = (item: MarketItem) => (added.includes(item.id) ? { ...item, added: true } : item)
  const add = (item: MarketItem) => {
    if (item.needs && item.kind === "mcp") return setSheet({ kind: "needs", item })
    setAdded((now) => [...now, item.id])
    setToast(`Added to ${bot.name}`)
    close()
  }
  const row = (item: MarketItem) => (
    <MarketRow
      key={item.id}
      item={mark(item)}
      onOpen={() => setSheet({ kind: "item", item: mark(item) })}
      onAdd={() => add(item)}
    />
  )

  const searching = query.trim().length > 0
  const label =
    kind === "skills" ? "Search skills" : kind === "mcp" ? "Search MCP servers" : "Search plugins"

  const body = () => {
    if (start === "nohost")
      return (
        <p className="py-10 text-center text-muted-foreground">
          {bot.name}’s host can’t add from the marketplace yet.
        </p>
      )
    if (start === "loading") return <Skeleton count={5} label="Reading the marketplace" />
    if (kind === "skills") {
      if (searching)
        return (
          <MarketGroup title={`Skills for “${query.trim()}”`}>{SKILL_SEARCH.map(row)}</MarketGroup>
        )
      return (
        <>
          <MarketGroup title="From Hermes" more>
            {HERMES_SKILLS.map(row)}
          </MarketGroup>
          <MarketGroup title="Popular on skills.sh" more>
            {SKILLS_SH.map(row)}
          </MarketGroup>
        </>
      )
    }
    if (kind === "mcp") {
      if (searching)
        return (
          <>
            <p className="py-6 text-center text-muted-foreground">
              Nothing matches “{query.trim()}”.
            </p>
            <MarketGroup title="">
              <OwnServerRow onClick={() => setSheet({ kind: "custom" })} />
            </MarketGroup>
          </>
        )
      return (
        <>
          <MarketGroup title="From Hermes" more>
            {HERMES_SERVERS.map(row)}
          </MarketGroup>
          <MarketGroup title="MCP Registry" more>
            {REGISTRY.map(row)}
          </MarketGroup>
          <MarketGroup title="">
            <OwnServerRow onClick={() => setSheet({ kind: "custom" })} />
          </MarketGroup>
        </>
      )
    }
    const shown = PLUGINS.filter((p) => category === "All" || p.category === category)
    return (
      <MarketGroup
        title="Hermes plugins"
        aside={<CategoryPill category={category} onClick={() => setSheet({ kind: "shelves" })} />}
        more
      >
        {shown.map(row)}
      </MarketGroup>
    )
  }

  return (
    <HubScope bot={bot} className="relative flex size-full flex-col bg-background text-foreground">
      <main className="min-h-0 flex-1 overflow-y-auto px-4">
        <div className="mx-auto flex w-full max-w-[672px] flex-col gap-4 pb-8">
          <MarketBar bot={bot} onBack={() => undefined} />
          {start !== "nohost" && (
            <>
              <KindTabs
                kind={kind}
                onKind={(k) => {
                  setKind(k)
                  setQuery("")
                }}
              />
              <SearchField value={query} onChange={setQuery} label={label} />
            </>
          )}
          <div className="m-loaded flex flex-col gap-5">{body()}</div>
        </div>
      </main>
      <Presence>
        {sheet?.kind === "item" && (
          <BottomSheet label={sheet.item.name} onClose={close} className="max-h-[90dvh]">
            <ItemSheetBody
              item={sheet.item}
              bot={bot}
              onClose={close}
              onAdd={() => add(sheet.item)}
            />
          </BottomSheet>
        )}
        {sheet?.kind === "scan" && (
          <BottomSheet label={`Adding ${sheet.item.name}`} onClose={close}>
            <ScanBody
              item={sheet.item}
              findings={sheet.refused ? undefined : SCAN_FINDINGS}
              refused={sheet.refused ? REFUSED_WORDS : undefined}
              onClose={close}
              onAnyway={() => add(sheet.item)}
            />
          </BottomSheet>
        )}
        {sheet?.kind === "needs" && (
          <BottomSheet label={`Add ${sheet.item.name}`} onClose={close}>
            <NeedsForm
              item={sheet.item}
              onClose={close}
              onAdd={() => {
                setAdded((now) => [...now, sheet.item.id])
                setToast(`Added to ${bot.name}`)
                close()
              }}
            />
          </BottomSheet>
        )}
        {sheet?.kind === "custom" && (
          <BottomSheet label="Your own server" onClose={close} className="max-h-[90dvh]">
            <CustomForm
              onClose={close}
              onAdd={() => {
                setToast(`Added to ${bot.name}`)
                close()
              }}
            />
          </BottomSheet>
        )}
        {sheet?.kind === "shelves" && (
          <BottomSheet label="Shelves" onClose={close} className="max-h-[90dvh]">
            <SheetHead title="Shelves" onClose={close} />
            <div className="flex flex-col">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCategory(c)
                    close()
                  }}
                  className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-left whitespace-nowrap hover:bg-accent"
                >
                  <span className="min-w-0 flex-1 truncate">{c === "All" ? "All shelves" : c}</span>
                  {category === c && <CheckIcon className="size-4.5 text-(--hub-fg)" aria-hidden />}
                </button>
              ))}
            </div>
          </BottomSheet>
        )}
      </Presence>
      {toast && <Toast>{toast}</Toast>}
    </HubScope>
  )
}

/** The values a server asks for before it is added: a secret is masked and never prefilled. */
function NeedsForm({
  item,
  onClose,
  onAdd,
}: {
  item: MarketItem
  onClose: () => void
  onAdd: () => void
}) {
  return (
    <>
      <SheetHead title={`Add ${item.name}`} sub={KIND_WORDS[item.kind]} onClose={onClose} />
      <div className="flex flex-col gap-4 py-2">
        {item.needs?.map((n) => (
          <FormField key={n.name} label={n.label} secret={n.secret} placeholder={n.name} mono />
        ))}
      </div>
      <SheetButton onClick={onAdd}>Add</SheetButton>
    </>
  )
}

/** A server the marketplace doesn't list: an address or a command, and how it signs in. */
function CustomForm({ onClose, onAdd }: { onClose: () => void; onAdd: () => void }) {
  const [how, setHow] = useState<"url" | "command">("url")
  const [auth, setAuth] = useState<"none" | "key" | "oauth">("key")
  return (
    <>
      <SheetHead title="Your own server" onClose={onClose} />
      <div className="flex flex-col gap-4 py-2">
        <FormField label="Name" value="linear" />
        <FormChoice
          label="Reached by"
          value={how}
          onChange={setHow}
          choices={[
            { id: "url", words: "Address" },
            { id: "command", words: "Command" },
          ]}
        />
        {how === "url" ? (
          <>
            <FormField label="Address" value="https://mcp.linear.app/mcp" mono />
            <FormChoice
              label="Signs in with"
              value={auth}
              onChange={setAuth}
              choices={[
                { id: "none", words: "Nothing" },
                { id: "key", words: "A key" },
                { id: "oauth", words: "Sign-in" },
              ]}
            />
            {auth === "key" && <FormField label="Key" secret placeholder="Bearer token" mono />}
          </>
        ) : (
          <>
            <FormField label="Command" value="npx -y @linear/mcp-server" mono />
            <FormField label="LINEAR_API_KEY" secret placeholder="Value" mono />
          </>
        )}
      </div>
      <SheetButton onClick={onAdd}>Add server</SheetButton>
    </>
  )
}
