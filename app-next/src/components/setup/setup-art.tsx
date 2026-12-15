import { BotCoin } from "@/components/bot-coin"
import type { Face } from "@/lib/face"

/**
 * The art band of each setup step, as the onboarding board draws it: what the step does, shown
 * rather than said. Decorative, so every part is hidden from screen readers but the coins' names.
 */

const HERMES: Face = {
  hue: 150,
  eyes: "pill",
  finish: "matte",
  lobes: 9,
  turn: 0.86,
  tone: "solid",
}
const SCOUT: Face = { hue: 290, eyes: "oval", finish: "chalk", lobes: 5, turn: 0.13, tone: "solid" }
const COURIER: Face = {
  hue: 25,
  eyes: "square",
  finish: "clay",
  lobes: 9,
  turn: 0.82,
  tone: "solid",
}

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute flex items-center gap-1.5 rounded-full bg-background px-3 py-[7px] text-[13px] font-semibold whitespace-nowrap shadow-[0_6px_20px_oklch(0_0_0/0.08)] ${className}`}
    >
      {children}
    </span>
  )
}

/** Three coins floating, with what bots get up to. */
export function HelloArt() {
  return (
    <div className="setup-fade relative h-[300px] w-[340px]" aria-hidden="true">
      <div className="setup-float1 absolute top-16 left-28">
        <BotCoin face={HERMES} label="Hermes" size={116} still />
      </div>
      <div className="setup-float2 absolute top-[138px] left-[22px]">
        <BotCoin face={SCOUT} label="Scout" size={84} still />
      </div>
      <div className="setup-float3 absolute top-[150px] left-[236px]">
        <BotCoin face={COURIER} label="Courier" size={80} still />
      </div>
      <Chip className="setup-float2 top-6 left-0 text-[oklch(0.45_0.15_255)] dark:text-[oklch(0.75_0.12_255)]">
        <span className="size-2 rounded-full bg-[oklch(0.55_0.17_255)]" />
        Needs you
      </Chip>
      <Chip className="setup-float1 top-11 right-0 text-foreground/80">
        <svg
          className="setup-spin"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        >
          <path d="M21 12a9 9 0 1 1-6.2-8.56" />
        </svg>
        Reading sources
      </Chip>
      <Chip className="setup-float3 bottom-0 left-24 text-[oklch(0.45_0.13_150)] dark:text-[oklch(0.75_0.13_150)]">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
        Pull request ready
      </Chip>
    </div>
  )
}

/** The vault: a lock, five dots for the code's groups, and on unlock the bot waiting inside. */
export function VaultArt({
  mode,
  wrong = false,
}: {
  mode: "sync" | "code" | "check" | "unlock"
  wrong?: boolean
}) {
  const ink = wrong ? "oklch(0.55 0.2 27)" : "var(--primary)"
  const dot = (i: number) =>
    mode === "code" || mode === "check"
      ? i === 4 && mode === "check"
        ? "bg-primary"
        : "bg-[oklch(0.75_0.08_150)] dark:bg-[oklch(0.45_0.08_150)]"
      : mode === "unlock" && wrong
        ? "bg-[oklch(0.85_0.06_27)] dark:bg-[oklch(0.45_0.1_27)]"
        : "bg-[oklch(0.88_0.03_150)] dark:bg-[oklch(0.35_0.03_150)]"
  return (
    <div className="setup-fade flex flex-col items-center gap-[18px]" aria-hidden="true">
      <div className="relative flex size-[150px] items-center justify-center rounded-[44px] bg-background shadow-[0_16px_48px_oklch(0.4_0.1_150/0.18)]">
        <svg
          width="66"
          height="66"
          viewBox="0 0 24 24"
          fill="none"
          stroke={ink}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="4" y="11" width="16" height="10" rx="2.5" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          <circle cx="12" cy="16" r="1.3" fill={ink} />
        </svg>
        {mode === "unlock" && (
          <div className="setup-pop absolute -right-4 -bottom-3.5">
            <BotCoin face={HERMES} label="Hermes" size={56} still />
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-2 w-[26px] rounded-full ${dot(i)}`} />
        ))}
      </div>
    </div>
  )
}

/** The leaderboard: a week's token counts, with you on it or greyed out. */
export function BoardArt({ on }: { on: boolean }) {
  const rows: [string, string, boolean][] = [
    ["You", "62%", true],
    ["ada", "88%", false],
    ["tk", "54%", false],
    ["mo", "31%", false],
  ]
  return (
    <div
      className="setup-fade flex w-[280px] flex-col gap-3 rounded-3xl bg-background p-[18px] shadow-[0_16px_48px_oklch(0.4_0.1_150/0.14)]"
      aria-hidden="true"
    >
      <span className="text-[13px] font-semibold text-muted-foreground">Tokens this week</span>
      {rows.map(([who, width, me]) => (
        <div key={who} className="flex items-center gap-2.5">
          <span
            className={`w-16 text-[13px] ${me ? "font-bold text-foreground" : "text-muted-foreground"}`}
          >
            {who}
          </span>
          <span className="h-2.5 flex-1 rounded-full bg-muted">
            <span
              className={`block h-2.5 rounded-full ${me ? (on ? "bg-primary" : "bg-border") : "bg-[oklch(0.8_0.05_255)] dark:bg-[oklch(0.45_0.06_255)]"}`}
              style={{ width }}
            />
          </span>
        </div>
      ))}
    </div>
  )
}

/** A terminal running the link, then the bots that joined. */
export function LinkArt({ bots, wide }: { bots: { face: Face; name: string }[]; wide: boolean }) {
  const linked = bots.length > 0
  return (
    <div className="setup-fade flex flex-col items-center gap-[22px]" aria-hidden="true">
      <div
        className="overflow-hidden rounded-[18px] bg-[oklch(0.205_0_0)] shadow-[0_16px_48px_oklch(0_0_0/0.2)]"
        style={{ width: wide ? 420 : 320 }}
      >
        <div className="flex gap-1.5 px-3 py-2.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-[9px] rounded-full bg-[oklch(0.45_0_0)]" />
          ))}
        </div>
        <div className="px-4 pt-1 pb-4 font-mono text-xs leading-[1.7] text-[oklch(0.9_0_0)]">
          <div>
            <span className="text-[oklch(0.7_0.15_150)]">$</span> hermes gots link mk_…
          </div>
          {linked ? (
            <div className="setup-fade text-[oklch(0.75_0.15_150)]">
              ✓ Linked {bots.length} {bots.length === 1 ? "profile" : "profiles"}
            </div>
          ) : (
            <div className="setup-pulse text-[oklch(0.7_0_0)]">▍</div>
          )}
        </div>
      </div>
      <div className="flex gap-3.5">
        {linked
          ? bots.slice(0, 4).map((bot, i) => (
              <span key={i} className="setup-pop" style={{ animationDelay: `${i * 140}ms` }}>
                <BotCoin face={bot.face} label={bot.name} size={64} still />
              </span>
            ))
          : [0, 1].map((i) => (
              <span
                key={i}
                className="setup-pulse size-16 rounded-full border-2 border-dashed border-[oklch(0.7_0.05_150)]"
              />
            ))}
      </div>
    </div>
  )
}

/** The bot as it will look, big, with its name under it. */
export function MeetArt({ face, name, wide }: { face: Face; name: string; wide: boolean }) {
  return (
    <div className="setup-pop flex flex-col items-center gap-3.5">
      <BotCoin face={face} label={name} size={wide ? 220 : 150} />
      <span className="text-[22px] font-bold" aria-hidden="true">
        {name}
      </span>
    </div>
  )
}

/** The bots coming back, one by one. */
export function RestoreArt({ bots }: { bots: { face: Face; name: string; away: boolean }[] }) {
  const spots = [
    [110, 20, 96],
    [20, 110, 72],
    [210, 118, 72],
  ]
  return (
    <div className="setup-fade relative h-[220px] w-[300px]" aria-hidden="true">
      {bots.slice(0, 3).map((bot, i) => (
        <div
          key={i}
          className="setup-pop absolute"
          style={{ left: spots[i][0], top: spots[i][1], opacity: bot.away ? 0.55 : 1 }}
        >
          <BotCoin face={bot.face} label={bot.name} size={spots[i][2]} still />
        </div>
      ))}
    </div>
  )
}
