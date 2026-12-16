/**
 * The five places of a bot's hub, in a row under the composer on a phone: Chat, Threads, Canvas,
 * Research and Meetings. Shelf, and any place after it, lives in the menu. The current one sits on a pill in the bot's colour that slides between
 * them; Threads carries a blue count while threads wait on you.
 */
import { cn } from "@/lib/utils"
import { ROW_PLACES, shownPlaces, type Place } from "./places"

interface PlacesRowProps {
  /** The place open now; none on a screen one step off the hub. */
  current: Place | null
  /** Threads waiting on the reader, drawn as a blue count on Threads. */
  waiting?: number
  onGo?: (place: Place) => void
  /** The places built so far; every place when left out. */
  places?: Place[]
  className?: string
}

export function PlacesRow({ current, waiting = 0, onGo, places, className }: PlacesRowProps) {
  const shown = shownPlaces(places).filter((p) => ROW_PLACES.includes(p.id))
  const at = shown.findIndex((p) => p.id === current)
  return (
    <nav
      aria-label="Places"
      className={cn("relative grid h-14 px-2", className)}
      style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
    >
      {at >= 0 && (
        <span
          aria-hidden
          className="absolute inset-y-1.5 left-2 rounded-full bg-(--hub-soft) transition-transform duration-200 motion-reduce:transition-none"
          style={{
            width: `calc((100% - 16px) / ${shown.length})`,
            transform: `translateX(${at * 100}%)`,
          }}
        />
      )}
      {shown.map(({ id, name, icon: Icon }) => {
        const on = id === current
        return (
          <button
            key={id}
            type="button"
            aria-current={on ? "page" : undefined}
            aria-label={
              id === "threads" && waiting
                ? `${name}, ${waiting} ${waiting === 1 ? "needs" : "need"} you`
                : name
            }
            onClick={() => onGo?.(id)}
            className={cn(
              "relative flex min-w-11 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              on ? "font-semibold text-(--hub-fg)" : "font-medium text-muted-foreground",
            )}
          >
            <span className="relative">
              <Icon className="size-5" aria-hidden />
              {id === "threads" && waiting > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-1.5 -right-2.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-info px-1 text-[10px] font-semibold text-background"
                >
                  {waiting}
                </span>
              )}
            </span>
            {name}
          </button>
        )
      })}
    </nav>
  )
}
