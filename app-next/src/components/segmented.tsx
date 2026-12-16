/**
 * A switch of two or three labelled parts with a sliding pill: the Today / All threads switch and a
 * coding session's Mode switch draw the same control, so its height, gutter and pill stay in step.
 */
import { cn } from "@/lib/utils"

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string
  options: readonly SegmentedOption<T>[]
  value: T
  onChange?: (value: T) => void
  className?: string
}) {
  const at = options.findIndex((option) => option.value === value)
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "relative grid h-11 rounded-full bg-muted p-1 text-sm",
        options.length === 2 ? "grid-cols-2" : "grid-cols-3",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-1 left-1 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none",
          options.length === 2 ? "w-[calc((100%-8px)/2)]" : "w-[calc((100%-8px)/3)]",
        )}
        style={{ transform: at > 0 ? `translateX(${at * 100}%)` : undefined }}
      />
      {options.map((option) => {
        const on = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange?.(option.value)}
            className={cn(
              "relative rounded-full whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-1",
              on ? "font-semibold" : "font-medium text-muted-foreground",
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
