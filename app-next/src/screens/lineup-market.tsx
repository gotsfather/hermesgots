/**
 * The Marketplace in Lineup: one bot's at a time, since what is added goes to one bot. The bot beside
 * the title is the one the send buttons were last pointed at; a tap on it picks another. A listing, a
 * shelf and what's added open on that bot's own pages.
 */
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { useState } from "react"
import { useLocation, useNavigate } from "react-router"

import type { Bot } from "@/components/bots"
import { CoinFace } from "@/components/coin-face"
import { InSlot } from "@/components/lineup-gather"
import { useFaceChoice, type LineupPlaceProps } from "@/components/lineup-parts"
import { Presence } from "@/components/presence"
import { useDevice } from "@/components/responsive"
import { BottomSheet, SheetHead } from "@/components/sheets"
import { lineupPath } from "@/lib/layout-choice"
import { marketAt, marketTabPath } from "@/lib/market-features"
import { MarketPlace } from "./market-place"

export function LineupMarket({ bots, top, slots, openIn }: LineupPlaceProps) {
  const phone = useDevice() === "phone"
  const navigate = useNavigate()
  const { search } = useLocation()
  const faces = useFaceChoice(bots)
  const [picking, setPicking] = useState(false)
  const bot = faces.bot ?? faces.bots[0]
  if (!bot) return null
  const pick = (next: Bot) => {
    faces.onPick(next)
    setPicking(false)
  }
  return (
    <>
      <MarketPlace
        key={bot.id}
        bot={bot}
        at={marketAt(undefined, search) ?? { on: "home", tab: "discover" }}
        onVisit={(path) => openIn(bot.id, `market/${path}`)}
        onTab={(tab) => void navigate(lineupPath(marketTabPath(tab)), { replace: true })}
        onBack={() => undefined}
        slots={slots}
        // A wide page has its title beside the search already.
        top={phone ? top : undefined}
        chooser={
          <button
            type="button"
            aria-label={`Adds to ${bot.name}. Pick another bot`}
            onClick={() => setPicking(true)}
            className="inline-flex h-11 min-w-0 items-center gap-2 rounded-full bg-muted pr-3 pl-2 text-sm font-medium hover:bg-accent"
          >
            <CoinFace coin={bot} size={28} cue={false} />
            <span className="truncate">{bot.name}</span>
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        }
      />
      <InSlot slot={slots.over}>
        <Presence>
          {picking && (
            <BottomSheet label="Add to" onClose={() => setPicking(false)}>
              <SheetHead title="Add to" onClose={() => setPicking(false)} />
              <div role="radiogroup" aria-label="Add to" className="-mx-1 flex flex-col gap-0.5">
                {faces.bots.map((one) => (
                  <button
                    key={one.id}
                    type="button"
                    role="radio"
                    aria-checked={one.id === bot.id}
                    onClick={() => pick(one)}
                    className="flex min-h-14 items-center gap-3 rounded-2xl px-3 text-left hover:bg-accent"
                  >
                    <CoinFace coin={one} size={36} cue={false} />
                    <span className="min-w-0 flex-1 truncate font-medium">{one.name}</span>
                    {one.id === bot.id && <CheckIcon className="size-5" aria-hidden />}
                  </button>
                ))}
              </div>
            </BottomSheet>
          )}
        </Presence>
      </InSlot>
    </>
  )
}
