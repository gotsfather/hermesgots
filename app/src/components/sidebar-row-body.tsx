/**
 * What a sidebar row shows in either state, so the resting sidebar's rows and the mode's cannot
 * drift apart: one label, one pill, one mark. A resting row wraps it in the link that makes it a
 * destination; the mode wraps it in a row that goes nowhere.
 *
 * Its own file because both draw it: held in the mode's file, the resting sidebar's rows changed
 * whenever the mode did.
 */
import type { ReactNode } from "react"
import {
  AudioLinesIcon,
  CalendarDaysIcon,
  CodeXmlIcon,
  FolderKanbanIcon,
  FrameIcon,
  MessagesSquareIcon,
  TelescopeIcon,
} from "lucide-react"

import { CanvasMark } from "@/components/canvas-mark"
import { UnreadDot, NEW_ACTIVITY } from "@/components/unread-dot"
import { LabLabel } from "@/components/lab-badge"
import type {
  SidebarFeatureId,
  SidebarLab,
  SidebarLayoutRow,
  SidebarPin,
} from "@/lib/sidebar-layout"
import { cn } from "@/lib/utils"

/**
 * Each feature's mark, by the id the table files it under. Typed by those ids, so a feature added to
 * the table without an icon here fails `pnpm typecheck` rather than drawing a row with no mark.
 */
const FEATURE_ICONS: Record<SidebarFeatureId, typeof FolderKanbanIcon> = {
  projects: FolderKanbanIcon,
  chat: MessagesSquareIcon,
  code: CodeXmlIcon,
  canvas: FrameIcon,
  research: TelescopeIcon,
  meetings: AudioLinesIcon,
  charm: CalendarDaysIcon,
}

/**
 * The narrow column the mode's rows start with: 12px of it — a hairline, since a column is only a
 * place for the grip to stand and a mark does not want the room — down the row's whole height.
 *
 * Only the mode has one. At rest the column is not drawn at all, so the sidebar keeps exactly the
 * spacing it shipped with; `open` tweens it in from zero when the mode opens and back to zero when it
 * closes. That tween is what makes the mode's arrival seamless: at zero the column costs nothing —
 * its width is 0 and its negative margin cancels the row's gap — so the row's mark sits exactly where
 * the resting row's does, and a row remounted at either end of the transition looks unchanged
 * (transitions.dev's card resize, on the app's own curve).
 *
 * `touch-action: none` is this column's alone, and only while the grip stands at full width: a finger
 * here starts a drag, while a finger anywhere else on the row still scrolls the list and swipes the
 * drawer.
 */
export function RowGutter({
  open = false,
  children,
}: {
  /** Full width, or closed: the row reads the same at zero as it does at rest. */
  open?: boolean
  children?: ReactNode
}) {
  return (
    <span
      data-sidebar-gutter=""
      data-open={open ? "" : undefined}
      className={cn(
        "flex shrink-0 items-center justify-center self-stretch overflow-hidden",
        "transition-[width,margin] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none",
        // At zero the column is a hairline of nothing, and the gap beside it is paid back so the mark
        // does not stand 8px in on a row that is not being arranged.
        open ? "w-3" : "-mr-2 w-0",
        open && "touch-none",
      )}
    >
      {children}
    </span>
  )
}

/**
 * A feature row's leading mark: the feature's icon, wrapped only when the rail has a mark to hang on
 * its corner — so the corner costs the row nothing, and at rest the mark is the bare icon it always
 * was.
 */
function SidebarRowMark({
  id,
  collapsed,
  unread,
}: {
  id: SidebarFeatureId
  collapsed: boolean
  unread: boolean
}) {
  const Icon = FEATURE_ICONS[id]
  // The mark is the row's first element, as it always was. On the rail the link's own name says the
  // news it carries (`newsName`), and an `aria-label` overrides what the inside words would say, so
  // no span here is repeated: the dot is decoration beside a name already spoken.
  const mark = <Icon className="size-5 text-muted-foreground" />
  if (!(unread && collapsed)) return mark
  return (
    <span className="relative flex shrink-0">
      {mark}
      <UnreadDot className="absolute -top-0.5 -right-0.5 ring-2 ring-sidebar" />
    </span>
  )
}

/**
 * A feature row's name: its label, with the pill a lab feature's name wears at rest — except in the
 * mode, whose row carries a narrow grip and the eye beside it: on a docked sidebar's 303px the pill
 * leaves the name no width at all, and a name is what a reader arranging the list reads. The word
 * stays in the row for a reader who hears the list, and the resting row still draws the pill.
 */
function SidebarRowName({
  label,
  lab,
  mode,
}: {
  label: string
  lab: SidebarLab | null
  mode: boolean
}) {
  if (lab && !mode) return <LabLabel fill>{label}</LabLabel>
  return (
    <span className="min-w-0 flex-1 truncate">
      {label}
      {lab && mode && <span className="sr-only">Labs</span>}
    </span>
  )
}

/**
 * A feature row's trailing slot: the end of the row, past the name, where the row's news stands. A
 * row with news wears the dot an unread chat's row does; nothing else fills the slot yet. The rail
 * has no end to stand at, so there the mark keeps to the leading mark's corner instead.
 */
function SidebarRowEnd({ unread, collapsed }: { unread: boolean; collapsed: boolean }) {
  if (!unread || collapsed) return null
  return (
    <>
      <span className="sr-only">{NEW_ACTIVITY}</span>
      <UnreadDot className="ml-auto" />
    </>
  )
}

/**
 * A row's three parts, so the resting sidebar's rows and the mode's cannot drift apart: a leading
 * mark, the name, and the trailing slot a row's news stands in — or, for a canvas's own row, its
 * mark and title. A resting row wraps it in the link that makes it a destination; the mode wraps it
 * in a row that goes nowhere.
 *
 * Its own file because both draw it: held in the mode's file, the resting sidebar's rows changed
 * whenever the mode did.
 */
export function SidebarRowBody<Pin extends SidebarPin>({
  row,
  collapsed = false,
  mode = false,
  unread = false,
}: {
  row: SidebarLayoutRow<Pin>
  /** The icon rail draws no name: the row's own `aria-label` says it to a reader who hears the list. */
  collapsed?: boolean
  /** The edit mode's row, which holds one more control than the resting row and less room for a pill. */
  mode?: boolean
  /**
   * News this row has to report, worn as the same dot an unread chat's row does. Only the row a
   * caller has news for passes it, so a feature that has none draws nothing new.
   */
  unread?: boolean
}) {
  if (row.kind === "pin")
    // A pin's `lab` is the switch its row is drawn under, never a badge: the pill marks the features
    // a switch can take away, and a canvas's row is the canvas's own.
    return (
      <>
        <CanvasMark mark={row.pin.mark} />
        {!collapsed && <span className="min-w-0 truncate">{row.label}</span>}
      </>
    )
  return (
    <>
      <SidebarRowMark id={row.id} collapsed={collapsed} unread={unread} />
      {!collapsed && <SidebarRowName label={row.label} lab={row.lab} mode={mode} />}
      <SidebarRowEnd unread={unread} collapsed={collapsed} />
    </>
  )
}
