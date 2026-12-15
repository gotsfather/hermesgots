/**
 * A bot's face: its Coin, and round it the one cue the host's live runs give. A turning arc while it
 * works, a slow ring while it waits on the reader, a round grey disc when its host is away, still when
 * it is ready. The cues sit outside the disc so a face at 20 px still shows its sign.
 *
 * A super agent (Future: no host speaks for several bots yet) is one Coin cut into its members'
 * colours, with a sign of three joined dots.
 */
import { useId } from "react"

import { cn } from "@/lib/utils"
import {
  chroma,
  coinPath,
  GLYPHS,
  HUB_CLASS,
  hubStyle,
  type CoinSpec,
  type FaceState,
} from "./coin"

const SIGN = "translate(16.08 16.08) scale(0.66)"

interface CoinFaceProps {
  coin: CoinSpec
  state?: FaceState
  /** The face's width and height in px. */
  size?: number
  /** Read out when given; a face beside its own name says nothing. */
  label?: string
  /** A super agent's members, whose colours share the disc. */
  members?: CoinSpec[]
  className?: string
}

export function CoinFace({
  coin,
  state = "idle",
  size = 48,
  label,
  members,
  className,
}: CoinFaceProps) {
  const clip = useId()
  const away = state === "offline"
  const pale = coin.tone === 1
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("relative inline-flex shrink-0", HUB_CLASS, className)}
      style={{ ...hubStyle(coin.hue, away), width: size, height: size }}
    >
      <svg viewBox="0 0 48 48" className="size-full overflow-visible">
        {members && members.length > 1 ? (
          <SuperDisc members={members} clip={clip} away={away} />
        ) : (
          <>
            <path
              d={coinPath(coin.lobes, coin.phase, away ? 0 : 0.075)}
              fill={pale ? "var(--coin-pale)" : "var(--coin-main)"}
              stroke={pale ? "var(--coin-main)" : "none"}
              strokeWidth={pale ? 2 : 0}
            />
            <path
              d={GLYPHS[coin.glyph % GLYPHS.length]}
              transform={SIGN}
              fill={pale ? "var(--coin-deep)" : "var(--coin-white)"}
            />
          </>
        )}
        {state === "busy" && (
          <circle
            cx={24}
            cy={24}
            r={22.6}
            fill="none"
            stroke="var(--hub)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="30 112"
            className="motion-safe:animate-spin motion-safe:[animation-duration:1.6s]"
            style={{ transformOrigin: "24px 24px" }}
          />
        )}
        {state === "waiting" && (
          <circle
            cx={24}
            cy={24}
            r={22.6}
            fill="none"
            stroke="var(--hub)"
            strokeWidth={1.8}
            className="motion-safe:animate-pulse"
          />
        )}
      </svg>
    </span>
  )
}

/** Pie slices of each member's colour, clipped to a disc whose edge has one lobe a member. */
function SuperDisc({ members, clip, away }: { members: CoinSpec[]; clip: string; away: boolean }) {
  const n = members.length
  const at = (a: number) => `${24 + 26 * Math.sin(a)} ${24 - 26 * Math.cos(a)}`
  return (
    <>
      <clipPath id={clip}>
        <path d={coinPath(Math.max(3, n), 0.1, away ? 0 : 0.075)} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {members.map((m, i) => {
          const a0 = (i / n) * Math.PI * 2
          const a1 = ((i + 1) / n) * Math.PI * 2
          const fill = away ? "var(--coin-main)" : `oklch(0.56 ${chroma(m.hue)} ${m.hue})`
          return <path key={i} d={`M24 24 L${at(a0)} A26 26 0 0 1 ${at(a1)} Z`} fill={fill} />
        })}
      </g>
      <g transform={SIGN} fill="var(--coin-white)" stroke="var(--coin-white)">
        <path d="M5.5 16.5 L12 5.8 L18.5 15 Z" fill="none" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={5.5} cy={16.5} r={3.3} stroke="none" />
        <circle cx={12} cy={5.8} r={3.3} stroke="none" />
        <circle cx={18.5} cy={15} r={3.3} stroke="none" />
      </g>
    </>
  )
}
