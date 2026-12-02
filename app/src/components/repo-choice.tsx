import { cn } from "@/lib/utils"
import type { RepoRef } from "@/lib/workspace"

/**
 * A session's repositories, one row each: its name, never the branch it works on or starts from. A
 * chosen row keeps the chip's grey and a row switched off takes the dashed outline the Edit project
 * sheet's suggestions draw. Rows are presses only where the caller gives `onToggle`; without one the
 * list is the same rows read.
 */
export function RepoChoice({
  repos,
  selected,
  onToggle,
  className,
}: {
  repos: RepoRef[]
  /** The names of the repositories still chosen. */
  selected: readonly string[]
  /** Switches one repository on or off, where the choice is live. */
  onToggle?: (name: string) => void
  className?: string
}) {
  if (!repos.length) return null
  const chosen = new Set(selected)
  return (
    <ul aria-label="Repositories" className={cn("flex w-full max-w-xs flex-col gap-2", className)}>
      {repos.map((repo) => {
        const on = chosen.has(repo.name)
        return (
          <li
            key={repo.name}
            className={cn(
              "flex min-h-11 w-full min-w-0 items-center rounded-full px-4 text-sm",
              on ? "bg-muted" : "border border-dashed text-muted-foreground",
            )}
          >
            {onToggle ? (
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(repo.name)}
                className="flex w-full min-w-0 items-center rounded-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 truncate">{repo.name}</span>
              </button>
            ) : (
              <span className="min-w-0 truncate">{repo.name}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
