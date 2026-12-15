/**
 * The header with no bar: three floating buttons over a fade, so content scrolls up under them and
 * never behind words. The menu on the left, the face in the middle, search on the right. Whatever
 * the face opens, Roster, hangs from `children` under it.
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
        className="absolute inset-x-0 top-0 h-[92px] bg-linear-to-b from-background via-background/85 to-transparent"
      />
      <div className="pointer-events-auto relative mt-2 flex items-center justify-between px-3">
        <FloatButton aria-label="Menu" onClick={onMenu}>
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
          <span aria-hidden className="size-12" />
        ) : (
          <FloatButton aria-label={`Search ${bot.name}`} onClick={onSearch}>
            <SearchIcon />
          </FloatButton>
        )}
      </div>
      {children && (
        <div className="pointer-events-auto absolute top-[76px] left-1/2 -translate-x-1/2">
          {children}
        </div>
      )}
    </div>
  )
}
