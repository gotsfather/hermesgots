/**
 * A page of the hub this build doesn't have yet: a place, a Workshop screen, or search. The shell is
 * all there, so every button goes somewhere, and where it goes says plainly that it isn't built.
 * On a phone a Workshop screen sits one step off the hub, with the menu and search on top and no
 * row of places, as the Workshop boards draw it.
 */
import { MenuIcon, SearchIcon, type LucideIcon } from "lucide-react"

import { FloatButton } from "@/components/float-button"
import { WORKSHOP, type WorkshopId } from "@/components/menu-data"
import { HomeTitle } from "@/components/page-frame"
import { PLACES, type Place } from "@/components/places"
import { useDevice } from "@/components/responsive"

const NAMES: Record<Place | WorkshopId | "search", { name: string; icon: LucideIcon }> = {
  ...Object.fromEntries(PLACES.map(({ id, name, icon }) => [id, { name, icon }])),
  ...Object.fromEntries(WORKSHOP.map(({ id, name, icon }) => [id, { name, icon }])),
  search: { name: "Search", icon: SearchIcon },
} as Record<Place | WorkshopId | "search", { name: string; icon: LucideIcon }>

export function UnbuiltPage({
  page,
  onMenu,
  onSearch,
}: {
  page: Place | WorkshopId | "search"
  onMenu?: () => void
  onSearch?: () => void
}) {
  const phone = useDevice() === "phone"
  const { name, icon: Icon } = NAMES[page]
  const offHub = WORKSHOP.some((w) => w.id === page)
  if (phone && offHub)
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <FloatButton aria-label="Menu" onClick={onMenu}>
            <MenuIcon />
          </FloatButton>
          <FloatButton aria-label="Search" onClick={onSearch}>
            <SearchIcon />
          </FloatButton>
        </div>
        <HomeTitle title={name}>
          <p className="text-[15px] text-muted-foreground">Not in this build yet.</p>
        </HomeTitle>
      </div>
    )
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 py-12 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-(--hub-soft) text-(--hub-fg)">
        <Icon aria-hidden className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">{name}</h1>
      <p className="text-[15px] text-muted-foreground">Not in this build yet.</p>
    </div>
  )
}
