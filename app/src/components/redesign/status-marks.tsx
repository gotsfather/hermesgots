/**
 * The two marks a face carries: a dot for the bot's own state, and the blue count of other bots that
 * need the reader. The count is the only place other bots show while you are in one bot's hub, so it
 * stays small and disappears at zero.
 */
import { cn } from "@/lib/utils"
import type { Presence } from "./bots"

const DOT: Record<Presence, string> = {
  idle: "bg-success",
  busy: "bg-success",
  waiting: "bg-info",
  stuck: "bg-destructive",
  offline: "bg-muted-foreground",
}

/** The state dot, ringed in the page's colour so it reads on any face. */
export function StatusDot({
  presence,
  size = 12,
  className,
}: {
  presence: Presence
  size?: number
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block shrink-0 rounded-full ring-2 ring-background",
        DOT[presence],
        className,
      )}
      style={{ width: size, height: size }}
    />
  )
}

/** How many other bots wait on the reader or failed. Nothing at zero. */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-info px-1.5 text-xs font-semibold text-background ring-2 ring-background",
        className,
      )}
    >
      {count}
    </span>
  )
}
