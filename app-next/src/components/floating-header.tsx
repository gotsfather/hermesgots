/**
 * The header with no bar: three floating buttons over a fade, so content scrolls up under them and
 * never behind words. The menu on the left, the face in the middle, search on the right. Whatever
 * the face opens, Roster, hangs from `children` under it. All of it stands 8px below the phone's
 * status bar and camera (`--safe-top`), never under them.
 */
import { MenuIcon, SearchIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { Bot } from "./bots"
import { FaceButton } from "./face-button"
import { FloatButton } from "./float-button"

interface FloatingHeaderProps {
  bot: Bot
  others: number
  open?: boolean
  holding?: boolean
  onMenu?: () => void
  onSearch?: () => void
  onFaceTap?: () => void
  onFaceHold?: () => void
  /** Leaves out the search button, while search isn't built. */
  noSearch?: boolean
  /** Taps the face for Roster too, while the profile isn't built. */
  noProfile?: boolean
  children?: ReactNode
  className?: string
}

export function FloatingHeader({
  bot,
  others,
  open,
  holding,
  onMenu,
  onSearch,
  onFaceTap,
  onFaceHold,
  noSearch,
  noProfile,
  children,
  className,
}: FloatingHeaderProps) {
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 top-0 z-20", className)}>
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[calc(92px+var(--safe-top))] bg-linear-to-b from-background via-background/85 to-transparent"
      />
      <div className="pointer-events-auto relative mt-[calc(var(--safe-top)+8px)] flex items-start justify-between px-3">
        <FloatButton aria-label="Menu" onClick={onMenu} className="mt-1">
          <MenuIcon />
        </FloatButton>
        <FaceButton
          bot={bot}
          others={others}
          open={open}
          holding={holding}
          onTap={onFaceTap}
          onHold={onFaceHold}
          noProfile={noProfile}
        />
        {noSearch ? (
          <span aria-hidden className="mt-1 size-12" />
        ) : (
          <FloatButton aria-label={`Search ${bot.name}`} onClick={onSearch} className="mt-1">
            <SearchIcon />
          </FloatButton>
        )}
      </div>
      {children && (
        <div className="pointer-events-auto absolute top-[calc(var(--safe-top)+90px)] left-1/2 -translate-x-1/2">
          {children}
        </div>
      )}
    </div>
  )
}
