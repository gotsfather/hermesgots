/**
 * The Marketplace, as its spec draws it (`docs/specs/marketplace.md`): the place skills, MCP servers
 * and Hermes plugins are found, read and added to the bot at the top of the page. Browsing and
 * reading are pages; only a short step (a key, a sign-in, a server of your own) is a sheet.
 */
import { useState, type ReactNode } from "react"

import { botById } from "./bots"
import { Hub, Toast } from "./hub"
import {
  ADDED,
  COVER_PICKS,
  CREATIVE,
  M,
  REFUSED,
  SCAN_FINDINGS,
  SHELVES,
  searchMarket,
  type MarketItem,
  type MarketTab,
  type Shelf,
} from "./market-data"
import { AddAction, AddedList, ItemPage, MarketBar, OwnServer } from "./market-pages"
import { AddedPill, CoverPicks, MarketRow, MarketTabs, RowGrid, ShelfBlock } from "./market-parts"
import { NeedsSheet, OwnServerSheet, ScanSheet, SignInSheet } from "./market-sheets"
import { BackButton, HomeTitle } from "./page-frame"
import { Presence } from "./presence"
import { useDevice } from "./responsive"
import { SearchField } from "./search-field"
import { BottomSheet } from "./sheets"
import { Skeleton } from "./skeleton"

export type MarketStart =
  | "discover"
  | "skills"
  | "mcp"
  | "plugins"
  | "shelf"
  | "search"
  | "nomatch"
  | "loading"
  | "nohost"
  | "skill"
  | "server"
  | "plugin"
  | "adding"
  | "added"
  | "key"
  | "signin"
  | "scan"
  | "refused"
  | "custom"
  | "command"
  | "yours"
  | "empty"

type Page =
  | { on: "home" }
  | { on: "shelf"; shelf: Shelf }
  | { on: "item"; item: MarketItem }
  | { on: "yours" }

type Sheet =
  { on: "needs" | "signin" | "scan" | "refused"; item: MarketItem } | { on: "own"; first: string }

const hermes = botById("hermes")
const HOME: Page = { on: "home" }

const FIRST_TAB: Partial<Record<MarketStart, MarketTab>> = {
  skills: "skills",
  mcp: "mcp",
  plugins: "plugins",
  nomatch: "mcp",
  custom: "mcp",
  command: "mcp",
}

const FIRST_PAGE: Partial<Record<MarketStart, Page>> = {
  shelf: { on: "shelf", shelf: CREATIVE },
  skill: { on: "item", item: M.brainstorming },
  server: { on: "item", item: M.linear },
  plugin: { on: "item", item: M.homeassistant },
  adding: { on: "item", item: M.flashcards },
  added: { on: "item", item: M.flashcards },
  key: { on: "item", item: M.homeassistant },
  signin: { on: "item", item: M.linear },
  scan: { on: "item", item: M.scanned },
  refused: { on: "item", item: M.scanned },
  yours: { on: "yours" },
  empty: { on: "yours" },
}

const FIRST_SHEET: Partial<Record<MarketStart, Sheet>> = {
  key: { on: "needs", item: M.homeassistant },
  signin: { on: "signin", item: M.linear },
  scan: { on: "scan", item: M.scanned },
  refused: { on: "refused", item: M.scanned },
  custom: { on: "own", first: "https://mcp.granola.ai/mcp" },
  command: { on: "own", first: "npx -y @modelcontextprotocol/server-memory" },
}

const SEARCH_WORDS: Record<MarketTab, string> = {
  discover: "Search the marketplace",
  skills: "Search skills",
  mcp: "Search MCP servers",
  plugins: "Search plugins",
}

/** How long the mock's host takes to add something. */
const ADDING_MS = 1200

export function MarketScreen({ start = "discover" }: { start?: MarketStart }) {
  const bot = hermes
  const phone = useDevice() === "phone"
  const [tab, setTab] = useState<MarketTab>(FIRST_TAB[start] ?? "discover")
  const [query, setQuery] = useState(
    start === "search" ? "github" : start === "nomatch" ? "mainframe" : "",
  )
  // The pages opened over the marketplace's home, so Back returns to the one before.
  const [pages, setPages] = useState<Page[]>(FIRST_PAGE[start] ? [FIRST_PAGE[start]] : [])
  const [sheet, setSheet] = useState<Sheet | undefined>(FIRST_SHEET[start])
  const [has, setHas] = useState<MarketItem[]>(
    start === "empty" ? [] : start === "added" ? [M.flashcards, ...ADDED] : ADDED,
  )
  const [waiting, setWaiting] = useState(start === "yours" ? M.notion : undefined)
  const [off, setOff] = useState<string[]>([M.reddit.id])
  const [adding, setAdding] = useState(start === "adding" ? M.flashcards.id : "")
  const [toast, setToast] = useState(start === "added" ? `Added to ${bot.name}` : "")

  const page = pages.at(-1) ?? HOME
  const open = (next: Page) => setPages((now) => [...now, next])
  const back = () => setPages((now) => now.slice(0, -1))
  const close = () => setSheet(undefined)

  const stateOf = (item: MarketItem) =>
    has.some((one) => one.id === item.id) ? "added" : adding === item.id ? "adding" : "open"
  const finish = (item: MarketItem) => {
    close()
    setAdding(item.id)
    setTimeout(() => {
      setHas((now) => [item, ...now])
      setWaiting((now) => (now?.id === item.id ? undefined : now))
      setAdding("")
      setToast(`Added to ${bot.name}`)
    }, ADDING_MS)
  }
  const add = (item: MarketItem) => {
    if (item === M.scanned) return setSheet({ on: "scan", item })
    if (item.needs) return setSheet({ on: "needs", item })
    if (item.signIn) return setSheet({ on: "signin", item })
    finish(item)
  }
  const own = (first = "") => setSheet({ on: "own", first })

  const rows = (mixed: boolean, covered?: boolean) => (item: MarketItem) => (
    <MarketRow
      key={item.id}
      item={item}
      mixed={mixed}
      covered={covered}
      state={stateOf(item)}
      onOpen={() => open({ on: "item", item })}
      onAdd={() => add(item)}
    />
  )

  const search = (
    <SearchField
      value={query}
      onChange={setQuery}
      label={SEARCH_WORDS[tab]}
      className={
        phone
          ? "h-12 border-transparent bg-popover shadow-lg ring-1 ring-border dark:bg-popover"
          : "w-[min(340px,40%)] border-transparent bg-muted dark:bg-muted"
      }
    />
  )

  const browse = () => {
    if (start === "loading") return <Skeleton count={6} label="Reading the marketplace" />
    const words = query.trim()
    if (words) {
      const found = searchMarket(words, tab)
      if (found.length) return <RowGrid>{found.map(rows(tab === "discover"))}</RowGrid>
      return (
        <div className="flex flex-col gap-4">
          <p className="py-6 text-muted-foreground">Nothing matches “{words}”.</p>
          {(tab === "mcp" || tab === "discover") && <OwnServer onClick={() => own()} />}
        </div>
      )
    }
    return (
      <>
        {tab === "discover" && (
          <CoverPicks
            items={COVER_PICKS}
            onOpen={(item) => open({ on: "item", item })}
            row={rows(true, true)}
          />
        )}
        {SHELVES[tab].map((shelf) => (
          <ShelfBlock
            key={shelf.title}
            shelf={shelf}
            onOpen={() => open({ on: "shelf", shelf })}
            row={rows(tab === "discover")}
          />
        ))}
        {tab === "mcp" && <OwnServer onClick={() => own()} />}
      </>
    )
  }

  const home = () => {
    if (start === "nohost")
      return (
        <>
          <HomeTitle title="Marketplace" />
          <p className="text-muted-foreground">
            {bot.name}’s host can’t add from the marketplace yet.
          </p>
        </>
      )
    const added = has.length > 0 && <AddedPill items={has} onClick={() => open({ on: "yours" })} />
    return (
      <>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <HomeTitle title="Marketplace" />
            {phone ? (
              added
            ) : (
              <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
                {search}
                {added}
              </div>
            )}
          </div>
          <MarketTabs
            tab={tab}
            onTab={(next) => {
              setTab(next)
              setQuery("")
            }}
          />
        </div>
        <div key={tab} className="m-loaded flex flex-col gap-6">
          {browse()}
        </div>
      </>
    )
  }

  /** A page past the home: its Back beside its title on a wide screen, over it on a phone. */
  const titled = (title: string, children: ReactNode) => (
    <>
      <div className={phone ? "pt-3" : "-ml-3 flex items-center gap-1"}>
        {!phone && <BackButton to="Marketplace" onClick={back} />}
        <HomeTitle title={title} />
      </div>
      {children}
    </>
  )

  const body = () => {
    if (page.on === "item")
      return (
        <ItemPage
          item={page.item}
          bot={bot}
          state={stateOf(page.item)}
          onBack={back}
          onAdd={() => add(page.item)}
        />
      )
    if (page.on === "shelf")
      return titled(page.shelf.title, <RowGrid>{page.shelf.items.map(rows(false))}</RowGrid>)
    if (page.on === "yours")
      return titled(
        "Added",
        <>
          {has.length > 0 || waiting ? (
            <AddedList
              items={has}
              waiting={waiting}
              off={off}
              onOpen={(item) => open({ on: "item", item })}
              onSwitch={(item, on) =>
                setOff((now) => (on ? now.filter((id) => id !== item.id) : [...now, item.id]))
              }
              onSignIn={(item) => setSheet({ on: "signin", item })}
            />
          ) : (
            <p className="text-muted-foreground">What you add for {bot.name} shows here.</p>
          )}
          <OwnServer onClick={() => own()} />
        </>,
      )
    return home()
  }

  const dock =
    page.on === "item" ? (
      <AddAction wide bot={bot} state={stateOf(page.item)} onAdd={() => add(page.item)} />
    ) : page.on === "home" && start !== "nohost" ? (
      search
    ) : undefined
  // A page read as a column stays one; a page of rows takes the width there is.
  const width =
    page.on === "yours" ? "max-w-[672px]" : page.on === "item" ? "max-w-[960px]" : "max-w-[1080px]"

  return (
    <Hub
      bot={bot}
      place={null}
      noRow
      noSearch
      wide="scroll"
      onMenu={() => undefined}
      onFaceTap={() => undefined}
      head={phone && page.on !== "home" ? <MarketBar onBack={back} /> : undefined}
      dock={
        phone && dock ? <div className="mx-auto max-w-[672px] px-4 pb-3">{dock}</div> : undefined
      }
      over={
        <>
          <Presence>
            {sheet && (
              <BottomSheet
                label={sheet.on === "own" ? "Your own server" : `Add ${sheet.item.name}`}
                onClose={close}
              >
                {sheet.on === "own" ? (
                  <OwnServerSheet
                    first={sheet.first}
                    onClose={close}
                    onAdd={() => {
                      close()
                      setToast(`Added to ${bot.name}`)
                    }}
                  />
                ) : sheet.on === "needs" ? (
                  <NeedsSheet item={sheet.item} onClose={close} onAdd={() => finish(sheet.item)} />
                ) : sheet.on === "signin" ? (
                  <SignInSheet item={sheet.item} onClose={close} onGo={() => finish(sheet.item)} />
                ) : (
                  <ScanSheet
                    item={sheet.item}
                    findings={sheet.on === "scan" ? SCAN_FINDINGS : REFUSED}
                    refused={sheet.on === "refused"}
                    onClose={close}
                    onAnyway={() => finish(sheet.item)}
                  />
                )}
              </BottomSheet>
            )}
          </Presence>
          {toast && <Toast>{toast}</Toast>}
        </>
      }
    >
      <div className={phone ? "" : "px-8 pt-6 pb-12"}>
        <div
          key={pages.length}
          className={`@container mx-auto w-full ${page.on === "item" && phone ? "max-w-[672px]" : width}`}
        >
          <div className="flex flex-col gap-5">{body()}</div>
        </div>
      </div>
    </Hub>
  )
}
