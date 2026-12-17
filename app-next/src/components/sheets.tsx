/**
 * The sheets a phone screen raises from its bottom edge: the + button's, a held message's, a held
 * thread's. Each sits over a dimmed screen in a 28 px cornered panel, or from 1024 px as a centred
 * card, and is drawn inside the screen it belongs to (ADR 0270). The + button's menu sits beside
 * its button on a wider screen, and the project picker drops from the button that opened it. The
 * … menu is `OptionsMenu`.
 */
import {
  AtSignIcon,
  CameraIcon,
  CodeXmlIcon,
  CopyIcon,
  FileIcon,
  FolderIcon,
  ImageIcon,
  LayersIcon,
  SlashIcon,
  Volume2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react"

import { useAnchoredClose, useAnchorPlace } from "@/lib/anchor-place"
import { Spinner } from "@/components/ui/spinner"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import { useClosing } from "@/lib/motion"
import { MODE_LINES, MODE_WORDS, type ModeControl, type SessionMode } from "@/lib/session-work"
import { cn } from "@/lib/utils"
import { InMenu } from "./menu-context"
import { ModeLineIcon } from "./mode-badge"
import { useDevice } from "./responsive"
import { Segmented } from "./segmented"

interface SheetProps {
  label: string
  children: ReactNode
  onClose?: () => void
  className?: string
  /** Rises from the bottom edge on a tablet too, as the … menu does, instead of the centred card. */
  edge?: boolean
}

/**
 * What every sheet stands on: the dimmed frame that closes it, Escape, and the dialog itself, from
 * the bottom edge or, as a wide screen's card, under the top edge.
 */
export function SheetFrame({ label, children, onClose, className, edge }: SheetProps) {
  // Below 1024 px a sheet rises from the bottom edge; from it, a sheet is a centred 520 px card. The
  // card is the redesign's own shape (E12, ADR 0270 and 0271), not DESIGN.md's side drawer.
  const card = useDevice() !== "phone" && !edge
  const frame = useRef<HTMLDivElement>(null)
  const closing = useClosing()
  useModal(frame)
  return (
    <div
      ref={frame}
      data-closing={closing || undefined}
      className={cn(
        // Clipped, so a sheet still below the edge as it rises can't make the page scroll.
        "absolute inset-0 z-30 flex overflow-clip",
        card
          ? "items-start justify-center pt-[calc(var(--safe-top)+3.5rem)]"
          : "flex-col justify-end",
      )}
      onKeyDown={(e) => e.key === "Escape" && onClose?.()}
    >
      <div aria-hidden className="m-scrim absolute inset-0 bg-black/32" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          // Sized by what it holds, up to the room the screen has; past that its content scrolls.
          "relative flex flex-col bg-popover shadow-xl",
          card
            ? "m-card max-h-[calc(100%-var(--safe-top)-4.5rem)] w-[520px] rounded-3xl ring-1 ring-border"
            : "m-sheet max-h-[calc(100%-var(--safe-top)-1rem)] rounded-t-[28px]",
          edge && "mx-auto w-full max-w-[560px]",
          className,
        )}
      >
        {children}
      </section>
    </div>
  )
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * While a sheet is open, everything outside it is inert, so Tab and a screen reader stay inside;
 * focus moves into the sheet, and back to where it was once the sheet closes.
 */
function useModal(frame: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const quieted: Element[] = []
    for (let node: Element = el; node.parentElement && node !== document.body;) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || sibling.hasAttribute("inert") || sibling.tagName === "SCRIPT")
          continue
        sibling.setAttribute("inert", "")
        quieted.push(sibling)
      }
      node = node.parentElement
    }
    const dialog = el.querySelector<HTMLElement>('[role="dialog"]')
    // Without preventScroll the browser scrolls the page to the button while the sheet is still
    // rising from below the edge, and the page jumps.
    ;(dialog?.querySelector<HTMLElement>(FOCUSABLE) ?? dialog)?.focus({ preventScroll: true })
    return () => {
      for (const sibling of quieted) sibling.removeAttribute("inert")
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [frame])
}

export function BottomSheet({ label, children, onClose, className, edge }: SheetProps) {
  // The drag handle belongs to a sheet that rises from the bottom edge, not to a wide screen's card.
  const card = useDevice() !== "phone" && !edge
  return (
    <SheetFrame
      label={label}
      onClose={onClose}
      edge={edge}
      className={cn(
        "gap-2 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(1.5rem,var(--safe-bottom))]",
        className,
      )}
    >
      {!card && <span aria-hidden className="mx-auto mb-2 h-1 w-9 rounded-full bg-border" />}
      {children}
    </SheetFrame>
  )
}

/** A row of a sheet or a menu: icon, words, and whatever it ends with. */
export function SheetRow({
  icon: Icon,
  title,
  sub,
  end,
  danger,
  role,
  onClick,
}: {
  icon: LucideIcon
  title: string
  sub?: string
  end?: ReactNode
  danger?: boolean
  /** "menuitem" inside a menu, which `InMenu` also sets; a plain button otherwise. */
  role?: "menuitem"
  onClick?: () => void
}) {
  const inMenu = useContext(InMenu)
  return (
    <button
      type="button"
      role={role ?? (inMenu ? "menuitem" : undefined)}
      onClick={onClick}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent",
        danger && "text-destructive-ink",
      )}
    >
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
      {end}
    </button>
  )
}

/** Where each tile takes its files from: a photo library, the camera, or any file. */
type AddFrom = "photos" | "camera" | "files"

const ADD_FROM: [string, LucideIcon, AddFrom][] = [
  ["Photos", ImageIcon, "photos"],
  ["Camera", CameraIcon, "camera"],
  ["Files", FileIcon, "files"],
]

const PICKER: Record<AddFrom, { accept?: string; capture?: "environment" }> = {
  photos: { accept: "image/*" },
  camera: { accept: "image/*", capture: "environment" },
  files: {},
}

const MODE_OPTIONS = (["plan", "accept_edits", "auto"] as const).map((value) => ({
  value,
  label: MODE_WORDS[value],
}))

/**
 * The + button: Photos, Camera and Files, then skills (/) and pointing at a thread or a bot (@), and
 * in a new thread whose host runs sessions, starting a code session in one of its projects.
 */
export function PlusSheet({
  botName,
  onClose,
  onFiles,
  onKey,
  anchor,
  onCode,
  project,
  mode,
}: {
  botName: string
  onClose?: () => void
  /** The files picked from a tile. */
  onFiles?: (files: File[]) => void
  /** "/" or "@", to start that menu in the message. */
  onKey?: (key: "/" | "@") => void
  /** The + button it opened from: wider screens open the menu beside it. */
  anchor?: RefObject<HTMLElement | null>
  /** Start a code session: absent where this chat can't become one. */
  onCode?: () => void
  /** The project already picked for it. */
  project?: string
  /** A coding session's mode: a Mode part at the top of the menu switches it. */
  mode?: ModeControl
}) {
  const device = useDevice()
  // The pick moves the switch at once; it clears when the row holds it, or on a failed write.
  const [picked, setPicked] = useState<SessionMode>()
  if (picked !== undefined && (mode === undefined || mode.value === picked)) setPicked(undefined)
  const shown = picked ?? mode?.value
  const saving = Boolean(mode && (mode.saving || (picked !== undefined && picked !== mode.value)))
  const pick = async (next: SessionMode) => {
    if (!mode || saving || next === shown) return
    setPicked(next)
    await mode.onChange(next)
    // The row holds whatever the host answered, so the pick yields to it rather than sticking.
    setPicked(undefined)
  }
  const content = (
    <>
      <div className="grid grid-cols-3 gap-2">
        {ADD_FROM.map(([t, Icon, from]) => (
          <label
            key={t}
            className="flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-muted text-sm font-medium hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <Icon className="size-5" aria-hidden /> {t}
            <input
              type="file"
              multiple={from !== "camera"}
              {...PICKER[from]}
              className="sr-only"
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])]
                e.target.value = ""
                if (picked.length) onFiles?.(picked)
              }}
            />
          </label>
        ))}
      </div>
      {mode && shown && (
        <div className="flex flex-col gap-2 py-2">
          <Segmented
            label="Mode"
            options={MODE_OPTIONS}
            value={shown}
            onChange={(next) => void pick(next)}
            saving={saving}
          />
          <p
            aria-live="polite"
            className="flex gap-2 px-2 text-[13px] leading-[18px] text-muted-foreground"
          >
            <ModeLineIcon mode={shown} />
            {MODE_LINES[shown]}
          </p>
        </div>
      )}
      <SheetRow
        icon={SlashIcon}
        title="Skills and commands"
        sub={`Things ${botName} knows how to do`}
        end={<Key k="/" />}
        onClick={() => onKey?.("/")}
      />
      <SheetRow
        icon={AtSignIcon}
        title="Point at a thread or a bot"
        sub={`So ${botName} knows what you mean`}
        end={<Key k="@" />}
        onClick={() => onKey?.("@")}
      />
      {onCode && (
        <SheetRow icon={CodeXmlIcon} title="Start a code session" sub={project} onClick={onCode} />
      )}
    </>
  )
  if (device !== "phone" && anchor)
    return (
      <AnchorDialog label="Add to your message" anchor={anchor} onClose={onClose}>
        {content}
      </AnchorDialog>
    )
  return (
    <BottomSheet label="Add to your message" onClose={onClose}>
      {content}
    </BottomSheet>
  )
}

/**
 * Start a code session's pick: the bot's projects that are ready, one row each. A pick makes the new
 * thread a session in that project, and its first message starts it. A wider screen drops a menu
 * from the button that opened it; a phone raises its bottom sheet.
 */
export function ProjectSheet({
  anchor,
  projects,
  failed,
  onPick,
  onProjects,
  onClose,
}: {
  /** The + button or project chip the pick came from: wider screens anchor the menu to it. */
  anchor?: RefObject<HTMLElement | null>
  /** Undefined while they are read. */
  projects?: { id: string; name: string }[]
  failed?: boolean
  onPick: (project: { id: string; name: string }) => void
  /** Opens Projects, where a project is made. */
  onProjects?: () => void
  onClose?: () => void
}) {
  const device = useDevice()
  if (device !== "phone" && anchor)
    return (
      <ProjectMenu anchor={anchor} onClose={onClose}>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Start a code session</DropdownMenuLabel>
          {projects?.length ? (
            projects.map((p) => (
              <DropdownMenuItem key={p.id} onClick={() => onPick(p)}>
                <FolderIcon />
                {p.name}
              </DropdownMenuItem>
            ))
          ) : projects || failed ? (
            <>
              <DropdownMenuItem
                disabled
                className="text-muted-foreground data-disabled:opacity-100"
              >
                {failed && !projects
                  ? "Couldn’t read this bot’s projects."
                  : "Projects show here once one is ready."}
              </DropdownMenuItem>
              {onProjects && (
                <DropdownMenuItem onClick={onProjects}>
                  <FolderIcon />
                  Open Projects
                </DropdownMenuItem>
              )}
            </>
          ) : (
            <DropdownMenuItem
              disabled
              className="text-muted-foreground data-disabled:opacity-100"
            >
              <Spinner className="size-4" /> Reading projects…
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </ProjectMenu>
    )
  const content = (
    <>
      <p className="px-2 pb-1 font-semibold">Start a code session</p>
      {projects?.length ? (
        projects.map((p) => (
          <SheetRow key={p.id} icon={FolderIcon} title={p.name} onClick={() => onPick(p)} />
        ))
      ) : projects || failed ? (
        <>
          <p className="px-2 py-3 text-sm text-muted-foreground">
            {failed && !projects
              ? "Couldn’t read this bot’s projects."
              : "Projects show here once one is ready."}
          </p>
          {onProjects && <SheetRow icon={FolderIcon} title="Open Projects" onClick={onProjects} />}
        </>
      ) : (
        <p className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
          <Spinner className="size-4" /> Reading projects…
        </p>
      )}
    </>
  )
  return (
    <BottomSheet label="Start a code session" onClose={onClose}>
      {content}
    </BottomSheet>
  )
}

/** The desktop Project picker: a dropdown anchored to the button that opened it, closing on a pick or a press away. */
function ProjectMenu({
  anchor,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLElement | null>
  onClose?: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const button = anchor.current
    return () => {
      const at = document.activeElement
      if (button?.isConnected && (!at || at === document.body)) button.focus({ preventScroll: true })
    }
  }, [anchor])
  return (
    <DropdownMenu
      open
      modal={false}
      onOpenChange={(open) => {
        if (!open) onClose?.()
      }}
    >
      <DropdownMenuContent
        anchor={anchor}
        aria-label="Start a code session"
        align="start"
        className="w-60"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A card beside its button on a wider screen: no dimmed page behind it, and it closes on Escape or a tap away. */
function AnchorDialog({
  label,
  anchor,
  onClose,
  children,
}: {
  label: string
  anchor: RefObject<HTMLElement | null>
  onClose?: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLElement>(null)
  const closing = useClosing()
  const place = useAnchorPlace(panel, anchor, { side: "above", align: "start" })
  useAnchoredClose(panel, anchor, () => onClose?.(), { enabled: !closing })
  useEffect(() => {
    const el = panel.current
    el?.focus({ preventScroll: true })
    const button = anchor.current
    return () => {
      const at = document.activeElement
      if (button?.isConnected && (!at || at === document.body || el?.contains(at)))
        button.focus({ preventScroll: true })
    }
  }, [anchor])
  return (
    <div data-closing={closing || undefined} className="contents">
      <section
        ref={panel}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        style={{
          top: place?.top,
          left: place?.left,
          maxHeight: place?.maxHeight,
          visibility: place ? undefined : "hidden",
        }}
        className="m-card fixed z-40 flex w-[320px] max-w-[calc(100vw-16px)] flex-col gap-2 overflow-y-auto overscroll-contain rounded-3xl bg-popover px-4 py-3 text-popover-foreground shadow-xl ring-1 ring-border"
      >
        {children}
      </section>
    </div>
  )
}

function Key({ k }: { k: string }) {
  return (
    <kbd className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
      {k}
    </kbd>
  )
}

/** A held message: copy it, hear it, or start a thread from it (new, app only). */
export function MessageActions({
  quote,
  onClose,
  onCopy,
  onSpeak,
  onThread,
}: {
  quote: string
  onClose?: () => void
  onCopy?: () => void
  /** Absent where the bot can't read aloud. */
  onSpeak?: () => void
  /** Absent until a chat can have threads. */
  onThread?: () => void
}) {
  return (
    <BottomSheet label="Message options" onClose={onClose}>
      <p className="mb-1 line-clamp-2 rounded-2xl bg-muted px-3 py-2 text-sm text-muted-foreground">
        {quote}
      </p>
      <SheetRow icon={CopyIcon} title="Copy" onClick={onCopy} />
      {onSpeak && <SheetRow icon={Volume2Icon} title="Read it aloud" onClick={onSpeak} />}
      {onThread && (
        <SheetRow
          icon={LayersIcon}
          title="Make it a thread"
          onClick={onThread}
          end={
            <span className="rounded-full bg-info/12 px-2 py-0.5 text-xs font-semibold text-info">
              New
            </span>
          }
        />
      )}
    </BottomSheet>
  )
}

/**
 * A yes-or-no question over the frame, the second button the one that acts. It stays inside the
 * device frame, which `ConfirmDestructive`'s portal can't (see the deviations register).
 */
export function AskOnce({
  title,
  body,
  yes,
  no,
  onYes,
  onNo,
  danger = true,
}: {
  title: string
  body: string
  yes: string
  no: string
  onYes: () => void
  onNo: () => void
  /** Off for a question whose yes loses nothing, like ending a recording to write it up. */
  danger?: boolean
}) {
  const closing = useClosing()
  return (
    <div
      role="alertdialog"
      aria-label={title}
      data-closing={closing || undefined}
      className="m-scrim absolute inset-0 z-30 flex items-center justify-center bg-black/32 p-6"
    >
      <div className="m-card w-full max-w-[320px] rounded-3xl bg-popover p-5 text-popover-foreground shadow-xl">
        <p className="text-lg font-semibold">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onNo}
            className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
          >
            {no}
          </button>
          <button
            type="button"
            onClick={onYes}
            className={cn(
              "h-11 rounded-full px-4 font-semibold whitespace-nowrap",
              danger
                ? "bg-destructive/10 text-destructive-ink hover:bg-destructive/20 dark:bg-destructive/20"
                : "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            {yes}
          </button>
        </div>
      </div>
    </div>
  )
}

/** A sheet's head: its title, an optional line under it, and Close. */
export function SheetHead({
  title,
  sub,
  onClose,
}: {
  title: string
  sub?: string
  onClose: () => void
}) {
  return (
    <div className="flex items-center gap-2 px-1">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
      >
        <XIcon className="size-5" />
      </button>
    </div>
  )
}
