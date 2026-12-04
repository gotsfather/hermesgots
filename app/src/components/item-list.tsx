import type { ReactNode } from "react"
import { ChevronUpIcon, PinIcon } from "lucide-react"
import { Link } from "react-router"

import { Bot } from "@/components/bot"
import { NEW_ACTIVITY } from "@/components/unread-dot"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import type { ListGroup } from "@/lib/item-groups"
import type { RowTone } from "@/lib/session-work"
import { cn } from "@/lib/utils"

/**
 * A group's heading: its name, the count beside it, and the word for what the group's whole set is —
 * drawn by `ItemGroup` over a list of rows, and by a screen whose group is not a list of rows at all
 * (the one Routines screen's per-bot sections), so both wear the same heading.
 *
 * `count` is the count as its caller words it ("2 routines"): `null` draws no pill at all — a heading
 * over a set nobody has answered for makes no claim about how many it holds. `mark` is a word or two
 * drawn beside the count for what the group's whole set is, read as small type and not as a badge.
 *
 * `fold` draws the heading as the trigger of the collapsible group around it, with the chevron a fold
 * wears. `sticky` pins the heading under the screen's own header while the group scrolls (Code's
 * four): the header publishes its height as `--list-header-h` on the list's scroll container, and the
 * heading stops beneath it.
 */
export function GroupHeading({
  label,
  count = null,
  mark,
  fold,
  sticky,
  groupKey,
}: {
  label: string
  /** The count as its caller words it; `null` for no pill. */
  count?: ReactNode
  /** What the group's whole set is, drawn beside the count — a small word, not a badge. */
  mark?: ReactNode
  /** Drawn as the trigger of the collapsible group around it. */
  fold?: boolean
  sticky?: boolean
  /** The group's kind, whose `waiting` count is drawn in the warning tone. */
  groupKey?: ListGroup["key"]
}) {
  const heading = (
    <>
      {label}
      {count !== null && (
        <span
          className={cn(
            "rounded-full px-1.5 text-xs leading-5 font-semibold tabular-nums",
            groupKey === "waiting" ? TONES.warning : TONES.muted,
          )}
        >
          {count}
        </span>
      )}
      {mark && (
        <span data-slot="group-mark" className="shrink-0 text-xs">
          {mark}
        </span>
      )}
    </>
  )
  const stickyClass = sticky ? "sticky z-[5] bg-background top-[var(--list-header-h)]" : ""
  if (!fold)
    return (
      <h2
        className={cn(
          "flex min-h-8 items-center gap-2 px-1 text-sm font-medium text-muted-foreground",
          stickyClass,
        )}
      >
        {heading}
      </h2>
    )
  return (
    <h2 className={cn("flex", stickyClass)}>
      <CollapsibleTrigger
        className={cn(
          "group -mx-1 flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        {heading}
        <ChevronUpIcon className="size-4 rotate-180 transition-transform group-data-panel-open:rotate-0 motion-reduce:transition-none" />
      </CollapsibleTrigger>
    </h2>
  )
}

/**
 * A titled group of rows with its count; a `folded` group starts closed. The heading is `GroupHeading`
 * and the rows are its `<ul>`, so a screen whose group is not rows can draw the heading alone.
 *
 * `listSlot` names the `<ul>` for a screen whose rows are read without the heading — a list that
 * draws its heading only where it divides something (the Side Chat List), so a reader of the DOM
 * finds the rows at every width.
 *
 * `fold` hands the fold to the caller: the heading then opens and closes by that state, and a press
 * is answered by that callback, so a screen outside this list can keep a heading open or closed
 * (the Routines screen's bot sections). A caller that gives none leaves the fold to the group, and
 * every list that leaves it there — Code, Meetings, the Chat list — behaves as it always has.
 *
 * `count` words the heading's count where a group counts something a reader names ("2 routines"):
 * the one pill still holds the one count, and a caller that gives none leaves the number alone.
 * `null` draws no pill at all — a heading over a set nobody has answered for makes no claim about
 * how many it holds — which is not the same as `undefined`, the plain number of the group's items.
 *
 * `mark` is a word or two drawn beside the count for what the group's whole set is — the Routines
 * screen's Failing or Paused. It reads as small type beside the count, not as a badge, and a caller
 * that gives none leaves the heading exactly as it was.
 */
export function ItemGroup({
  group,
  sticky,
  listClassName,
  listSlot,
  fold,
  count,
  mark,
  children,
}: {
  group: ListGroup
  sticky?: boolean
  /** The list's own arrangement, where its rows are drawn as something else than a column. */
  listClassName?: string
  /** The `data-slot` the `<ul>` wears, where a screen's rows are read apart from its heading. */
  listSlot?: string
  /** The fold where its caller holds it: the open state, and what a press answers with. */
  fold?: { open: boolean; onOpenChange: (open: boolean) => void }
  /** The count as its caller words it, in place of the plain number of items; `null` for no pill. */
  count?: ReactNode
  /** What the group's whole set is, drawn beside the count — a small word, not a badge. */
  mark?: ReactNode
  children: ReactNode
}) {
  const heading = (
    <GroupHeading
      label={group.label}
      groupKey={group.key}
      count={count === undefined ? group.items.length : count}
      mark={mark}
      sticky={sticky}
      fold={Boolean(fold) || group.folded}
    />
  )
  const list = (
    <ul data-slot={listSlot} className={cn("flex flex-col", listClassName)}>
      {children}
    </ul>
  )
  if (!fold && !group.folded)
    return (
      <section className="flex flex-col gap-1" aria-label={group.label}>
        {heading}
        {list}
      </section>
    )
  return (
    <Collapsible
      open={fold?.open}
      onOpenChange={fold?.onOpenChange}
      defaultOpen={fold ? undefined : false}
      render={<section className="flex flex-col gap-1" aria-label={group.label} />}
    >
      {heading}
      <CollapsibleContent>{list}</CollapsibleContent>
    </Collapsible>
  )
}

export function pinnedLine(pinned: boolean, text: string | undefined) {
  if (!pinned && !text) return undefined
  return (
    <>
      {pinned && <PinIcon className="size-3.5 shrink-0" aria-label="Pinned" />}
      {text && <span className="truncate">{text}</span>}
    </>
  )
}

/** The icon's three tones, whichever list picks them. */
const TONES: Record<RowTone, string> = {
  warning: "bg-warning/15 text-warning",
  success: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
}

/**
 * A row whose mark is not one glyph — a room, wearing its members' pictures — hands it over as
 * `avatar`, which stands in the icon's place with no disc behind it: a cluster of four faces is wider
 * than the icon's circle, and the cluster is the app's own mark for a room wherever it is drawn
 * (ADR 0126).
 */
export function ItemRow({
  icon,
  avatar,
  tone,
  unread,
  botId,
  botName,
  title,
  badge,
  when,
  line,
  warn,
  children,
  selected,
  disabled,
  onOpen,
  link,
}: {
  icon: ReactNode
  /** A mark of its own in the icon's place, for a row that is more than one thing (a room's members). */
  avatar?: ReactNode
  /**
   * The icon's colour, when the list picks it per row (Code: warning for what waits, success for
   * done or healthy, muted for at rest).
   */
  tone?: RowTone
  /** New activity since this device last rendered the thread: the blue dot on the icon's corner. */
  unread?: boolean
  /**
   * The bot whose face stands on the corner, whatever the disc is showing: the corner is what says
   * whose a row is, so a list that draws rows of many bots hands it one, and a row with none — a
   * room, whose mark is already its members — has no corner face.
   */
  botId?: string
  /**
   * The name the corner's face announces, where the row knows the bot it stands for: the bot's own
   * name rather than its character's.
   */
  botName?: string
  title: string
  /** A mark beside the title, for what the row is rather than what it's doing. */
  badge?: ReactNode
  when?: string
  line?: ReactNode
  /** The status line reads as a warning (a failed step). */
  warn?: boolean
  children?: ReactNode
  selected?: boolean
  /**
   * A row a list draws but cannot pick — a project a start screen may not choose. The button takes
   * no press and the row dims; nothing dims a row a list only reads.
   */
  disabled?: boolean
  onOpen?: () => void
  link?: {
    to: string
    /** Whether the press takes the place of an item already beside the list, rather than stepping onto it. */
    replace?: boolean
    state?: unknown
  }
}) {
  const className = cn(
    "-mx-2 flex min-h-16 w-[calc(100%+1rem)] items-start gap-3 rounded-2xl px-2 py-3 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring",
    selected && "bg-muted hover:bg-muted",
    disabled && "opacity-60 disabled:hover:bg-transparent",
  )
  const body = (
    <>
      {/*
        The mark's column is the icon disc's own height, and whatever stands in it is centred on that
        column's axis. A row with a disc fills it; a row whose mark is smaller than a disc — a room's
        cluster of faces — stands on the same centre line as every other row's icon rather than on the
        column's top edge, which is where a mark of its own height would otherwise sit.
      */}
      <span data-slot="row-mark" className="mt-0.5 flex h-10 shrink-0 items-center">
        <span className="relative">
          {avatar ?? (
            <span
              className={cn(
                "flex size-10 items-center justify-center rounded-full [&_svg]:size-5",
                tone ? TONES[tone] : TONES.success,
              )}
            >
              {icon}
            </span>
          )}
          {botId && (
            <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center overflow-hidden rounded-full bg-background ring-2 ring-background">
              <Bot id={botId} label={botName} className="size-[85%]" />
            </span>
          )}
          {unread && (
            <>
              <span className="sr-only">{NEW_ACTIVITY}</span>
              <span
                data-unread
                aria-hidden
                className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-info ring-2 ring-background"
              />
            </>
          )}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
          {badge}
          {when && (
            <span data-slot="row-when" className="shrink-0 text-xs text-muted-foreground">
              {when}
            </span>
          )}
        </span>
        {line && (
          <span
            data-slot="row-line"
            className={cn(
              "flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground",
              warn && "text-warning",
            )}
          >
            {line}
          </span>
        )}
        {children}
      </span>
    </>
  )
  if (link)
    return (
      <Link
        to={link.to}
        replace={link.replace}
        state={link.state}
        aria-current={selected ? "page" : undefined}
        className={className}
      >
        {body}
      </Link>
    )
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      aria-current={selected || undefined}
      className={className}
    >
      {body}
    </button>
  )
}

import { SearchField } from "@/components/search-field"

/** The search field at the top of a list. */
export function ItemSearch({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}) {
  return <SearchField value={value} onChange={onChange} label={label} />
}
