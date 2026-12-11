/**
 * A pick's surface and the list it opens: the sheet a phone and a tablet get, the menu beside the
 * button a pill was pressed in on a laptop or wider, or the centred card a wide screen gets, the same
 * list inside either. Neither is a screen of its own, so nothing is pushed and nothing is kept.
 *
 * The shape lives here rather than in the settings screen that needed it first, because it is the
 * app's one "choose a thing" pop-up: a list's rows say with their mode what a pick means (one of
 * several, a switch, a way out, a cursor to run), so a caller passes only what its rows say and what
 * choosing one does. The search field is the list's own too — a list long enough to search is a list
 * whose reader is looking for one row rather than reading all of them.
 *
 * `anchor` is the button the pick was opened from. A pick that is one press from a pill passes it, so
 * the surface decides sheet or menu from the screen's width in one place: two pills that each decided
 * it for themselves are how the bot's opened a dropdown at every width while the project's opened a
 * sheet (ADR 0237).
 *
 * A sheet and a drawer head the list with what it picks; a menu does not, since it stands beside the
 * button that already says it (ADR 0251).
 */
import { useState, type ReactNode, type RefObject } from "react"

import { PickGroup, PickRow } from "@/components/pick-row"
import { SearchField } from "@/components/search-field"
import { CentredTitle, Popup, PopupContent, PopupHeader, type MenuSide } from "@/components/popup"
import { usePopupForm } from "@/lib/popup-form"
import { cn } from "@/lib/utils"

/**
 * The words over a pick: the sheet's or the drawer's title, and nothing on a menu — a menu stands
 * beside the button that opened it, so its own title would say what the button says twice.
 */
function PickHeading({ title }: { title: string }) {
  if (usePopupForm() === "menu") return null
  return (
    <PopupHeader className="min-h-16">
      <CentredTitle>{title}</CentredTitle>
    </PopupHeader>
  )
}

/**
 * The body a pick's list stands in. A sheet's title takes the room at its top, so the body adds none
 * there; a menu has no title, and its first heading would otherwise sit on the surface's own edge.
 */
function PickBody({
  data,
  bare,
  children,
}: {
  data?: Record<string, string>
  bare?: boolean
  children: ReactNode
}) {
  const menu = usePopupForm() === "menu"
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col overflow-y-auto",
        !bare && cn("px-4 pb-4", menu && "pt-3"),
      )}
      {...data}
    >
      {children}
    </div>
  )
}

/**
 * The surface a pick is shown on. `data` is the one attribute a flow may need to find it by, since
 * the sheet it draws is otherwise the same sheet every pick draws. `bare` is a body that brings its
 * own edges: the model pick's list carries the sheet's gutter itself — the same 24px every sheet
 * keeps, and the same one a provider's sheet stacked over it keeps — so a surface adding 16px more
 * would set its rows wider than the sheet it opens on top of itself.
 */
export function PickSurface({
  open,
  onOpenChange,
  title,
  anchor,
  side,
  data,
  bare,
  matchAnchor,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** The button the pick opened from: from 1024px it is a menu beside it rather than a sheet. */
  anchor?: RefObject<HTMLElement | null>
  /** Which side of that button the menu opens on; a pill at the foot of a screen opens upward. */
  side?: MenuSide
  /** A `data-` attribute for a flow to read the surface by. */
  data?: Record<string, string>
  /** Whether the body draws its own gutter, leaving the surface none to add. */
  bare?: boolean
  /** Whether a menu takes the width of the control it opened from — a pick standing in a form. */
  matchAnchor?: boolean
  children: ReactNode
}) {
  return (
    <Popup open={open} onOpenChange={onOpenChange} anchor={anchor} side={side}>
      <PopupContent initialFocus={false} matchAnchor={matchAnchor}>
        <PickHeading title={title} />
        <PickBody data={data} bare={bare}>
          {children}
        </PickBody>
      </PopupContent>
    </Popup>
  )
}

/** One thing a list can pick: what it is called, and the muted line saying what it is. */
export type PickOption = {
  id: string
  label: string
  detail?: string
  /** A muted word beside the label, for one row of a list that stands out from its neighbours. */
  badge?: string
  /** What the row shows before its label, a bot's avatar for one. */
  leading?: ReactNode
  /**
   * The button's name where the label alone reads as nothing to press: a pick that starts something
   * says so in words (`New chat with Nova`), since the visible label is the name of the thing picked.
   */
  name?: string
  /** A `data-` attribute a flow reads its row by. */
  data?: Record<string, string>
}

/**
 * One list a pick offers, under its own heading: the bots one host serves, a provider's models, a
 * setting's values. `heading` is drawn over the group; a group with none runs on from the one above.
 */
export type PickSection = {
  /** The list's own name, which is what a screen reader announces it as. */
  label: string
  /** The words drawn over the list. Omitted where the surface already heads the rows. */
  heading?: string
  options: PickOption[]
}

/**
 * The list a pick offers: searchable where there is much to search, a row per option with the chosen
 * one ticked. It is the same list whether it is pushed as a screen or shown in a card.
 *
 * `groups` draws one list per heading — a picker of bots heads its rows by host, so a bot reads its
 * own name and the heading says where it lives (ADR 0251). A single list passes `options` instead,
 * since a heading over the only list on screen says nothing.
 */
export function PickList({
  label,
  options,
  groups,
  selected,
  onPick,
  searchable,
}: {
  label: string
  options?: PickOption[]
  /** The list split under headings; `options` is the one list where it is not. */
  groups?: PickSection[]
  selected?: string
  onPick: (id: string) => void
  /** Whether a search field sits on top; default is on once there are more than six. */
  searchable?: boolean
}) {
  const [query, setQuery] = useState("")
  const sections: PickSection[] = groups ?? [{ label, options: options ?? [] }]
  const every = sections.reduce((sum, section) => sum + section.options.length, 0)
  const search = searchable ?? every > 6
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (option: PickOption) =>
    words.every((word) => `${option.label} ${option.detail ?? ""}`.toLowerCase().includes(word))
  const shown = sections
    .map((section) => ({ ...section, options: section.options.filter(matches) }))
    // A heading over nothing says only that there is nothing under it.
    .filter((section) => section.options.length > 0)
  return (
    <div className="flex min-h-0 flex-col gap-3">
      {search && (
        <SearchField value={query} onChange={setQuery} label={`Search ${label.toLowerCase()}`} />
      )}
      <div data-pick-list={label} className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        {shown.map((section, index) => (
          <PickGroup
            key={`${index}-${section.heading ?? section.label}`}
            mode="choose"
            label={section.label}
            heading={section.heading}
          >
            {section.options.map((option) => (
              <PickRow
                key={option.id}
                leading={option.leading}
                selected={option.id === selected}
                label={option.name}
                data={option.data}
                title={
                  <>
                    <span className="text-base break-all">{option.label}</span>
                    {option.badge && (
                      // Muted, and outlined rather than filled: a chosen row is already `bg-muted`.
                      <span
                        className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
                        data-pick-badge
                      >
                        {option.badge}
                      </span>
                    )}
                  </>
                }
                line={option.detail}
                onPick={() => onPick(option.id)}
              />
            ))}
          </PickGroup>
        ))}
        {!shown.length && <p className="px-1 text-sm text-muted-foreground">Nothing matches.</p>}
      </div>
    </div>
  )
}
