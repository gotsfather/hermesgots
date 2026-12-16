/**
 * The menu that opens over the composer while you type `/` or `@`: the skills the bot can run, or
 * the threads and bots you can point it at. A tap puts the pick into the message.
 */
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export interface PickItem {
  key: string
  name: string
  sub?: string
  icon: LucideIcon
  /** A skill the composer detected for the `/` menu: carries the bot's accent and a semibold name. */
  accent?: boolean
}

export function PickMenu<T extends PickItem>({
  label,
  items,
  note,
  onPick,
}: {
  label: string
  items: T[]
  /** Said where there is nothing to pick: still reading, none, or no match. */
  note?: string
  onPick: (item: T) => void
}) {
  return (
    <div
      role="listbox"
      aria-label={label}
      className="flex max-h-64 flex-col overflow-y-auto rounded-3xl bg-popover p-1.5 shadow-lg ring-1 ring-border"
    >
      <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">{label}</p>
      {items.length === 0 && note && (
        <p className="px-2 pb-2 text-sm text-muted-foreground">{note}</p>
      )}
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="option"
          aria-selected={false}
          onClick={() => onPick(item)}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-accent"
        >
          <span
            className={cn(
              "inline-flex size-9 shrink-0 items-center justify-center rounded-xl",
              item.accent ? "bg-(--hub-soft) text-(--hub-fg)" : "bg-muted",
            )}
          >
            <item.icon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block truncate text-sm",
                item.accent ? "font-semibold text-(--hub-fg)" : "font-medium",
              )}
            >
              {item.name}
            </span>
            {item.sub && (
              <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  )
}
