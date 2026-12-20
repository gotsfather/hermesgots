/**
 * The empty start of a new session: the bot's coin, then its greeting and line. A new code
 * session lists its project's repositories under the line; a new chat has nothing under it.
 */
import { FolderGit2Icon } from "lucide-react"

import type { Bot } from "@/components/bots"
import { CoinFace } from "@/components/coin-face"
import { greeting } from "@/lib/start-greeting"
import { cn } from "@/lib/utils"

/** What the empty chat says under the greeting. */
const LINE = "Ask me to look into something, or tell me what to keep an eye on."

/** A repository a new coding session would work in: its name and the folder path it is. */
export interface StartRepo {
  name: string
  path: string
}

/**
 * A session's repositories, one pill each: its mark and its name, never the branch, sorted A to Z
 * by name. A chosen row keeps the muted pill's grey and a row switched off takes the dashed outline
 * that says it is not in the session. Each pill is as wide as its name and the rows wrap while more
 * fit, centred in the column, so pills of different widths sit on the page's centre line.
 */
export function RepoList({
  repos,
  selected,
  onToggle,
}: {
  repos: StartRepo[]
  /** The repositories still chosen, by folder path. */
  selected: readonly string[]
  /** Switches one repository on or off. */
  onToggle: (path: string) => void
}) {
  if (!repos.length) return null
  const chosen = new Set(selected)
  const sorted = [...repos].sort(
    (a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path),
  )
  return (
    <ul
      aria-label="Repositories"
      className="flex w-full flex-wrap items-center justify-center gap-2"
    >
      {sorted.map((repo) => {
        const on = chosen.has(repo.path)
        return (
          <li
            key={repo.path}
            className={cn(
              "flex min-h-11 w-fit max-w-full min-w-0 items-center rounded-full px-4 text-sm",
              on ? "bg-muted" : "border border-dashed text-muted-foreground",
            )}
          >
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(repo.path)}
              className="flex w-full min-w-0 items-center rounded-full text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FolderGit2Icon className="mr-2 size-4 shrink-0 opacity-70" aria-hidden />
              <span className="min-w-0 truncate">{repo.name}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function StartEmpty({
  bot,
  failed,
  repos,
  selected,
  onToggle,
}: {
  bot: Bot
  /** A failed first read's words, in place of the bot's own line. */
  failed?: string
  /** A new coding session's project repositories; nothing stands under the line where there are none. */
  repos?: StartRepo[]
  /** The repositories still chosen, by folder path. */
  selected?: readonly string[]
  onToggle?: (path: string) => void
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[672px] flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
      <span data-chat-greeting data-start-coin className="chat-greeting inline-flex">
        <CoinFace coin={bot} size={96} />
      </span>
      <div className="flex flex-col items-center gap-1">
        <h1 className="m-0 text-2xl font-semibold tracking-[-0.02em]">{greeting()}</h1>
        <p className="m-0 max-w-[290px] text-base text-muted-foreground">{failed ?? LINE}</p>
      </div>
      {repos && onToggle && <RepoList repos={repos} selected={selected ?? []} onToggle={onToggle} />}
    </div>
  )
}

