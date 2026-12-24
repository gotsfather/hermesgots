/**
 * The marketplace's pages as every way in draws them: Storybook's over mock listings
 * (`market-screen.tsx`), a real bot's (`screens/market-place.tsx`) and Lineup's. It holds nothing of
 * its own but the layout, so what is read, added and asked for is the caller's.
 */
import type { ReactNode } from "react"

import { Banner, Retry } from "./banner"
import type { Bot } from "./bots"
import type { MarketItem, MarketTab, Shelf } from "./market-item"
import {
  AddAction,
  AddedList,
  ItemPage,
  MarketBar,
  OwnServer,
  type AddedRow,
  type WaitingRow,
} from "./market-pages"
import {
  AddedPill,
  CoverPicks,
  MarketRow,
  MarketTabs,
  RowGrid,
  ShelfBlock,
  type AddState,
} from "./market-parts"
import { BackButton, HomeTitle } from "./page-frame"
import { useDevice } from "./responsive"
import { SearchField } from "./search-field"
import { Skeleton } from "./skeleton"

const SEARCH_WORDS: Record<MarketTab, string> = {
  discover: "Search the marketplace",
  skills: "Search skills",
  mcp: "Search MCP servers",
  plugins: "Search plugins",
}

export type MarketPage =
  | { on: "home" }
  | { on: "shelf"; title: string; items?: MarketItem[] }
  /** `whole` once the listing itself is read; until then the page has only what a row had. */
  | { on: "item"; item?: MarketItem; whole: boolean }
  | { on: "yours" }

/** Why nothing is drawn, in the host's words, and another go at it. */
export interface MarketFailure {
  said: string
  again: () => void
}

export interface MarketViewProps {
  bot: Bot
  page: MarketPage
  tabs: readonly MarketTab[]
  tab: MarketTab
  onTab: (tab: MarketTab) => void
  query: string
  onQuery: (query: string) => void
  /** The tab's shelves, or nothing while they are read. */
  home?: { covers: MarketItem[]; shelves: Shelf[] }
  /** What the words found, or nothing while they are looked for. */
  found?: MarketItem[]
  failed?: MarketFailure
  /** What the bot has, or nothing until the host has said. */
  added?: AddedRow[]
  waiting: WaitingRow[]
  /** The host can take a server no source lists. */
  own: boolean
  stateOf: (item: MarketItem) => AddState
  onOpen: (item: MarketItem) => void
  onAdd: (item: MarketItem) => void
  onShelf: (shelf: Shelf) => void
  onYours: () => void
  onSwitch: (row: AddedRow, on: boolean) => void
  onOwn: () => void
  /** Takes what the page shows off the bot; left out where the bot doesn't have it. */
  onRemove?: () => void
  onBack: () => void
  /** A phone's bar: the menu, the title and what the bot has. */
  top?: (title: ReactNode, end: ReactNode) => ReactNode
  /** Lineup's pick of the bot things are added to. */
  chooser?: ReactNode
}

/** A title over a page the host can't fill: the host's reason, or that it has no marketplace. */
export function MarketNote({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Frame width="max-w-[1080px]">
      {title}
      <p className="text-muted-foreground">{children}</p>
    </Frame>
  )
}

function Frame({ width, children }: { width: string; children: ReactNode }) {
  const phone = useDevice() === "phone"
  return (
    <div className={phone ? "" : "px-8 pt-6 pb-12"}>
      <div className={`@container mx-auto w-full ${width}`}>
        <div className="flex flex-col gap-5">{children}</div>
      </div>
    </div>
  )
}

// oxlint-disable-next-line react/only-export-components
export function useMarketView(props: MarketViewProps) {
  const { bot, page, tab, query, added, waiting, own, stateOf, onAdd, onBack } = props
  const phone = useDevice() === "phone"

  const rows = (mixed: boolean, covered?: boolean) => (item: MarketItem) => (
    <MarketRow
      key={item.id}
      item={item}
      mixed={mixed}
      covered={covered}
      state={stateOf(item)}
      onOpen={() => props.onOpen(item)}
      onAdd={() => onAdd(item)}
    />
  )
  const search = (
    <SearchField
      value={query}
      onChange={props.onQuery}
      label={SEARCH_WORDS[tab]}
      className={
        phone
          ? "h-12 border-transparent bg-popover shadow-lg ring-1 ring-border dark:bg-popover"
          : "w-[min(340px,40%)] border-transparent bg-muted dark:bg-muted"
      }
    />
  )
  const ownServer = own && <OwnServer onClick={props.onOwn} />
  const failure = props.failed && (
    <Banner action={<Retry onRetry={async () => props.failed?.again()} />}>
      {props.failed.said}
    </Banner>
  )
  const reading = <Skeleton count={6} label="Reading the marketplace" />

  const browse = () => {
    const words = query.trim()
    if (words) {
      if (!props.found) return failure ?? reading
      if (props.found.length) return <RowGrid>{props.found.map(rows(tab === "discover"))}</RowGrid>
      return (
        <div className="flex flex-col gap-4">
          <p className="py-6 text-muted-foreground">Nothing matches “{words}”.</p>
          {(tab === "mcp" || tab === "discover") && ownServer}
        </div>
      )
    }
    const { home } = props
    return (
      <>
        {home ? (
          <>
            {home.covers.length > 0 && (
              <CoverPicks items={home.covers} onOpen={props.onOpen} row={rows(true, true)} />
            )}
            {home.shelves.map((shelf) => (
              <ShelfBlock
                key={shelf.id}
                shelf={shelf}
                onOpen={() => props.onShelf(shelf)}
                row={rows(tab === "discover")}
              />
            ))}
          </>
        ) : (
          (failure ?? reading)
        )}
        {tab === "mcp" && ownServer}
      </>
    )
  }

  const home = () => {
    const pill = (added && added.length > 0) || waiting.length > 0
    const has = pill && (
      <AddedPill
        items={[...waiting, ...(added ?? [])].map((row) => row.item)}
        waits={waiting.length > 0}
        bare={Boolean(props.top)}
        onClick={props.onYours}
      />
    )
    const { top, chooser } = props
    const title = <HomeTitle title="Marketplace" />
    return (
      <>
        <div className="flex flex-col gap-3">
          {top ? (
            <>
              {top(
                // What the bot has stands beside it, so the narrowest phones take it a size down.
                <div className="max-[380px]:[&_h1]:text-[28px]">{title}</div>,
                has || null,
              )}
              {chooser && <div className="flex min-w-0">{chooser}</div>}
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              {title}
              <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
                {chooser && <div className="mr-auto">{chooser}</div>}
                {search}
                {has}
              </div>
            </div>
          )}
          <MarketTabs tabs={props.tabs} tab={tab} onTab={props.onTab} />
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
        {!phone && <BackButton to="Marketplace" onClick={onBack} />}
        <HomeTitle title={title} />
      </div>
      {children}
    </>
  )

  const content = () => {
    if (page.on === "item") {
      const { item } = page
      if (!item) return titled("", failure ?? <Skeleton count={3} label="Reading it" />)
      return (
        <ItemPage
          key={item.id}
          item={item}
          reading={!page.whole && !failure}
          failure={failure}
          bot={bot}
          state={stateOf(item)}
          onBack={onBack}
          onAdd={() => onAdd(item)}
          onRemove={props.onRemove}
        />
      )
    }
    if (page.on === "shelf")
      return titled(
        page.title,
        page.items ? <RowGrid>{page.items.map(rows(false))}</RowGrid> : (failure ?? reading),
      )
    if (page.on === "yours")
      return titled(
        "Added",
        <>
          {!added && !waiting.length ? (
            (failure ?? <Skeleton count={4} label={`Reading what ${bot.name} has`} />)
          ) : added?.length || waiting.length ? (
            <AddedList
              rows={added ?? []}
              waiting={waiting}
              onOpen={props.onOpen}
              onSwitch={props.onSwitch}
            />
          ) : (
            <p className="text-muted-foreground">What you add for {bot.name} shows here.</p>
          )}
          {ownServer}
        </>,
      )
    return home()
  }

  // A page read as a column stays one; a page of rows takes the width there is.
  const width =
    page.on === "yours" || (page.on === "item" && phone)
      ? "max-w-[672px]"
      : page.on === "item"
        ? "max-w-[960px]"
        : "max-w-[1080px]"
  const dock =
    page.on === "item" && page.item ? (
      <AddAction
        wide
        bot={bot}
        state={stateOf(page.item)}
        onAdd={() => page.item && onAdd(page.item)}
      />
    ) : page.on === "home" ? (
      search
    ) : undefined

  return {
    head: phone && page.on !== "home" ? <MarketBar onBack={onBack} /> : undefined,
    body: (
      <Frame key={page.on} width={width}>
        {content()}
      </Frame>
    ),
    dock: phone && dock ? <div className="mx-auto max-w-[672px] px-4 pb-3">{dock}</div> : undefined,
  }
}
