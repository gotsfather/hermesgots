import { useId, useMemo } from "react"
import { useTheme } from "next-themes"

import type { Face } from "@/lib/face"

/**
 * A bot's coin, drawn from its face (`lib/face.ts`) as the design canvas's BotCoin draws it: a
 * lobed edge, two eyes (or one visor), a surface, and a pose for what the bot is doing. The motion
 * lives in `index.css` under `.bc` and stops for reduced motion.
 */

export const COIN_STATES = [
  "ready",
  "thinking",
  "writing",
  "tool",
  "working",
  "needs",
  "done",
  "failed",
  "listening",
  "offline",
] as const
export type CoinState = (typeof COIN_STATES)[number]

const WORDS: Record<CoinState, string> = {
  ready: "ready",
  thinking: "thinking",
  writing: "writing",
  tool: "using a tool",
  working: "working",
  needs: "needs you",
  done: "done",
  failed: "stopped",
  listening: "listening",
  offline: "offline",
}

/** Eye shapes on the 48 box: width, height, corner, rotation. */
const SHAPES: Record<Face["eyes"], [number, number, number, number]> = {
  pill: [3.6, 7.2, 1.8, 0],
  dot: [4.6, 4.6, 2.3, 0],
  square: [5, 5, 1.1, 0],
  oval: [6.6, 4.2, 2.1, 0],
  diamond: [4.6, 4.6, 0.9, 45],
  line: [6.4, 1.9, 0.95, 0],
  visor: [15.6, 4, 2, 0],
}

/** Each state's pose: eye width and height scale, where they look, and a cut (1 smile, -1 droop). */
const POSE: Record<CoinState, [number, number, number, number]> = {
  ready: [1, 1, 0, 0],
  thinking: [1, 1, -1.8, 0],
  writing: [1, 0.9, 1.4, 0],
  tool: [1.05, 0.5, 0, 0],
  working: [1, 1, 0, 0],
  needs: [1.18, 1.18, 0, 0],
  done: [1.12, 1.12, -0.6, 1],
  failed: [1.05, 1.05, 1.4, -1],
  listening: [1.1, 1.1, 0.6, 0],
  offline: [1.05, 0, 0.6, 0],
}

const r2 = (v: number) => Math.round(v * 100) / 100

/** The coin's outline: 120 points on a circle whose radius swells `lobes` times. */
export function coinPath(lobes: number, turn: number) {
  const phase = turn * Math.PI * 2
  const points: string[] = []
  for (let i = 0; i < 120; i++) {
    const t = (i / 120) * Math.PI * 2
    const r = 17 * (1 + (lobes ? 0.075 : 0) * Math.sin(lobes * t + phase))
    points.push(`${r2(24 + r * Math.sin(t))} ${r2(24 - r * Math.cos(t))}`)
  }
  return `M${points.join(" L")} Z`
}

function colours(h: number, dark: boolean, grey: boolean) {
  const C = h >= 70 && h <= 130 ? 0.12 : 0.15
  if (grey)
    return {
      main: dark ? `oklch(0.5 0.01 ${h})` : `oklch(0.7 0.01 ${h})`,
      pale: dark ? `oklch(0.3 0.006 ${h})` : `oklch(0.93 0.004 ${h})`,
      deep: dark ? `oklch(0.75 0.01 ${h})` : `oklch(0.5 0.01 ${h})`,
      white: dark ? "oklch(0.85 0 0)" : "oklch(0.99 0 0)",
    }
  return {
    main: `oklch(0.56 ${C} ${h})`,
    pale: dark
      ? `oklch(0.33 ${(C * 0.4).toFixed(3)} ${h})`
      : `oklch(0.92 ${(C * 0.32).toFixed(3)} ${h})`,
    deep: dark
      ? `oklch(0.86 ${(C * 0.6).toFixed(3)} ${h})`
      : `oklch(0.36 ${(C * 0.9).toFixed(3)} ${h})`,
    white: `oklch(0.99 0.01 ${h})`,
  }
}

interface Eye {
  cx: number
  cy: number
  x: number
  y: number
  w: number
  h: number
  r: number
  t?: string
  cut: boolean
  ct: string
  cw: number
  cx0: number
}

function eye(face: Face, state: CoinState, cx: number, cy: number): Eye {
  const [bw, bh, br, rot] = SHAPES[face.eyes] ?? SHAPES.pill
  const [fw, fh, dy, cut0] = POSE[state]
  const cut = face.eyes === "visor" ? 0 : cut0
  const ey = cy + dy
  const w = bw * fw
  const h = rot ? bh * fw : Math.max(1.3, bh * fh)
  const r = Math.min(br * fw, h / 2)
  const t = rot
    ? `translate(${r2(cx)} ${r2(ey)}) scale(1 ${r2(Math.max(0.28, fh))}) rotate(${rot}) translate(${r2(-cx)} ${r2(-ey)})`
    : undefined
  const off = cut * h * (rot ? 0.75 : 0.52)
  return {
    cx: r2(cx),
    cy: r2(ey),
    x: r2(cx - w / 2),
    y: r2(ey - h / 2),
    w: r2(w),
    h: r2(h),
    r: r2(r),
    t,
    cut: Boolean(cut),
    ct: `translate(0 ${r2(off)})${t ? ` ${t}` : ""}`,
    cw: r2(w + 1.2),
    cx0: r2(cx - w / 2 - 0.6),
  }
}

export interface BotCoinProps {
  face: Face
  /** The bot's name, which the coin's label starts with. */
  label: string
  state?: CoinState
  size?: number
  /** Holds every motion, for a coin that sits in a list or a picker. */
  still?: boolean
  className?: string
}

export function BotCoin({
  face,
  label,
  state = "ready",
  size = 48,
  still = false,
  className,
}: BotCoinProps) {
  const { resolvedTheme } = useTheme()
  const dark = resolvedTheme === "dark"
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const d = useMemo(() => coinPath(face.lobes, face.turn), [face.lobes, face.turn])

  const { hue, finish } = face
  const grey = state === "offline"
  const col = colours(hue, dark, grey)
  const light = face.tone === "light"
  // Chalk grain and clay shade need room to read: under 28px they draw plain.
  const fine = size >= 28
  const C = hue >= 70 && hue <= 130 ? 0.12 : 0.15
  const neonFill = grey
    ? dark
      ? "oklch(0.25 0 0)"
      : "oklch(0.35 0 0)"
    : `oklch(${dark ? 0.2 : 0.26} ${(C * 0.35).toFixed(3)} ${hue})`
  const neonInk = grey ? col.pale : `oklch(0.9 ${(C * 0.7).toFixed(3)} ${hue})`
  const glassFill = grey
    ? col.pale
    : dark
      ? `oklch(${light ? 0.3 : 0.38} ${(C * 0.6).toFixed(3)} ${hue})`
      : `oklch(${light ? 0.94 : 0.88} ${(C * (light ? 0.3 : 0.5)).toFixed(3)} ${hue})`
  const fill =
    finish === "glass" ? glassFill : finish === "neon" ? neonFill : light ? col.pale : col.main
  const edge =
    finish === "glass" || (light && finish !== "neon" && finish !== "chalk") ? col.main : "none"
  const ink =
    finish === "glass"
      ? dark
        ? col.white
        : col.deep
      : finish === "neon"
        ? neonInk
        : light
          ? col.deep
          : col.white
  const grain = light ? col.main : col.white
  const single = face.eyes === "visor"
  const eyes = single
    ? [eye(face, state, 24, 22.4)]
    : [eye(face, state, 18.8, 22.4), eye(face, state, 29.2, 22.4)]
  const working =
    state === "thinking" || state === "writing" || state === "tool" || state === "working"
  const id = (name: string) => `${uid}-${name}`

  return (
    <svg
      className={`bc bc-${state}${still ? "bc-still" : ""}${className ? ` ${className}` : ""}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={`${label}, ${WORDS[state]}`}
      style={{ overflow: "visible", flexShrink: 0 }}
    >
      <defs>
        {finish === "metal" && (
          <linearGradient id={id("metal")} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
            <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.48" stopColor="#000" stopOpacity="0.2" />
            <stop offset="0.6" stopColor="#fff" stopOpacity="0.38" />
            <stop offset="0.82" stopColor="#000" stopOpacity="0.12" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.22" />
          </linearGradient>
        )}
        {finish === "chalk" && fine && (
          <>
            <filter id={id("grain")} x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="1.7"
                numOctaves={1}
                seed={5}
                result="n"
              />
              <feColorMatrix
                in="n"
                type="matrix"
                values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.6 1.55"
                result="dots"
              />
              <feComposite in="SourceGraphic" in2="dots" operator="in" result="g" />
              <feComposite in="g" in2="SourceAlpha" operator="in" />
            </filter>
            <filter id={id("rough")} x="-15%" y="-15%" width="130%" height="130%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves={2}
                seed={11}
                result="n"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="n"
                scale="1.6"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </>
        )}
        {finish === "neon" && (
          <filter id={id("glow")} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
        {finish === "clay" && fine && (
          <filter id={id("clay")} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="1.7" result="b" />
            <feOffset in="b" dx="-1.4" dy="-2" result="up" />
            <feComposite in="SourceAlpha" in2="up" operator="out" result="lo" />
            <feFlood floodColor="#000" floodOpacity="0.24" />
            <feComposite in2="lo" operator="in" result="shadow" />
            <feOffset in="b" dx="1.2" dy="1.6" result="dn" />
            <feComposite in="SourceAlpha" in2="dn" operator="out" result="hi" />
            <feFlood floodColor="#fff" floodOpacity="0.4" />
            <feComposite in2="hi" operator="in" result="lit" />
            <feMerge>
              <feMergeNode in="shadow" />
              <feMergeNode in="lit" />
            </feMerge>
          </filter>
        )}
      </defs>
      {state === "needs" && (
        <circle
          className="bc-o bc-ring"
          cx="24"
          cy="24"
          r="22.6"
          fill="none"
          stroke="oklch(0.55 0.17 255)"
          strokeWidth="2"
        />
      )}
      {working && (
        <g className="bc-o bc-arc">
          <circle
            cx="24"
            cy="24"
            r="22.6"
            fill="none"
            stroke={dark ? col.deep : col.main}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="30 112"
            transform="rotate(-90 24 24)"
          />
        </g>
      )}
      <g
        className="bc-o bc-body"
        style={state === "failed" ? { transform: "rotate(-7deg)" } : undefined}
      >
        <path d={d} fill={fill} stroke={edge} strokeWidth="1.5" />
        {finish === "chalk" && (
          <g>
            <path
              d={d}
              fill={grain}
              fillOpacity="0.38"
              filter={fine ? `url(#${id("grain")})` : undefined}
            />
            <path
              d={d}
              fill="none"
              stroke={grain}
              strokeOpacity="0.85"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeDasharray="6 1.4 3.5 1 8 1.6"
              filter={fine ? `url(#${id("rough")})` : undefined}
              transform="translate(24 24) scale(0.9) translate(-24 -24)"
            />
          </g>
        )}
        {finish === "neon" && (
          <path
            d={d}
            fill="none"
            stroke={grey ? col.main : `oklch(${dark ? 0.78 : 0.68} ${C} ${hue})`}
            strokeWidth="1.7"
            filter={`url(#${id("glow")})`}
          />
        )}
        {finish === "clay" && fine && <path d={d} fill="#000" filter={`url(#${id("clay")})`} />}
        <g className="bc-look">
          {eyes.map((e, i) => (
            <g key={i} className="bc-lid" style={{ transformOrigin: `${e.cx}px ${e.cy}px` }}>
              <rect x={e.x} y={e.y} width={e.w} height={e.h} rx={e.r} transform={e.t} fill={ink} />
              {e.cut && (
                <rect
                  x={e.cx0}
                  y={e.y}
                  width={e.cw}
                  height={e.h}
                  rx={e.r}
                  transform={e.ct}
                  fill={fill}
                />
              )}
            </g>
          ))}
        </g>
        {finish === "glass" && (
          <g>
            <path
              d={d}
              fill="none"
              stroke="#fff"
              strokeOpacity="0.75"
              strokeWidth="0.9"
              transform="translate(24 24) scale(0.86) translate(-24 -24)"
            />
            <path
              d="M12.6 21.2 A11.6 11.6 0 0 1 20.6 12.9"
              fill="none"
              stroke="#fff"
              strokeOpacity="0.9"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="23.6" cy="12.2" r="0.95" fill="#fff" fillOpacity="0.9" />
            <ellipse cx="28.5" cy="35.6" rx="6.2" ry="1.7" fill="#fff" fillOpacity="0.4" />
          </g>
        )}
        {finish === "metal" && <path d={d} fill={`url(#${id("metal")})`} />}
      </g>
      {(state === "failed" || state === "done") && (
        <circle
          cx="39.5"
          cy="39.5"
          r="5"
          fill={state === "failed" ? "oklch(0.58 0.2 27)" : "oklch(0.55 0.17 255)"}
          stroke={dark ? "oklch(0.145 0 0)" : "oklch(1 0 0)"}
          strokeWidth="2"
        />
      )}
    </svg>
  )
}
