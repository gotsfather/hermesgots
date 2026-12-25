import { ArrowDownToLineIcon, CheckIcon, RotateCwIcon } from "lucide-react"

import { formatBytes } from "@/lib/attachment-caps"
import type { MarketJob } from "@/lib/market-host"
import type { Bot } from "./bots"
import { CoinFace } from "./coin-face"
import { FloatButton } from "./float-button"
import type { MarketItem } from "./market-item"
import { ItemIcon } from "./market-parts"
import { Button } from "./ui/button"
import { Skeleton } from "./skeleton"

export interface DownloadRow {
  key: string
  item: MarketItem
  bot: Bot
  job: MarketJob
  unavailable?: boolean
  retry?: () => void
}

export function DownloadsButton({
  active,
  failed,
  onOpen,
}: {
  active: number
  failed: number
  onOpen: () => void
}) {
  return (
    <FloatButton
      className="relative"
      aria-label={
        active ? `Downloads, ${active} active` : failed ? "Downloads, failed installs" : "Downloads"
      }
      title="Downloads"
      onClick={onOpen}
    >
      <ArrowDownToLineIcon />
      {active > 0 ? (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 min-w-5 rounded-full bg-foreground px-1 text-[11px] leading-5 font-semibold text-background tabular-nums"
        >
          {active}
        </span>
      ) : failed > 0 ? (
        <span
          aria-hidden
          className="absolute top-0 right-0 size-2.5 rounded-full bg-destructive ring-2 ring-background"
        />
      ) : null}
    </FloatButton>
  )
}

const PHASE_WORDS = {
  checking: "Preparing…",
  downloading: "Downloading…",
  verifying: "Verifying…",
  installing: "Installing…",
} as const

function Download({ row }: { row: DownloadRow }) {
  const { item, job, bot, unavailable, retry } = row
  const active = job.state === "adding"
  const failed = job.state === "failed"
  const data = job.download
  const measured =
    data?.phase === "downloading" && data.total !== undefined && data.received !== undefined
  const percent = measured ? Math.floor((data.received! / data.total!) * 100) : undefined
  const label =
    unavailable && active
      ? "Status unavailable"
      : active
        ? PHASE_WORDS[data?.phase ?? "downloading"]
        : failed
          ? job.reason || "Download failed"
          : "Installed"
  return (
    <div className="flex items-start gap-3 py-3">
      <ItemIcon item={item} size={44} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 truncate text-[15px] font-medium" title={item.name}>
            {item.name}
          </div>
          {active && percent !== undefined && !unavailable && (
            <span className="text-sm font-medium tabular-nums">{percent}%</span>
          )}
          {!active && !failed && (
            <CheckIcon aria-label="Installed" className="size-4.5 shrink-0 text-success" />
          )}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CoinFace coin={bot} size={18} cue={false} />
          <span className="truncate">{bot.name}</span>
          {active && data?.total !== undefined && data.received !== undefined && !unavailable && (
            <span className="ml-auto shrink-0 tabular-nums">
              {formatBytes(data.received)} / {formatBytes(data.total)}
            </span>
          )}
        </div>
        {active && (
          <div
            role="progressbar"
            aria-label={`Downloading ${item.name}`}
            {...(percent !== undefined && !unavailable ? { "aria-valuenow": percent } : {})}
            aria-valuetext={label}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className={`h-full rounded-full bg-(--hub) transition-[width] motion-reduce:transition-none ${percent === undefined && !unavailable ? "motion-safe:animate-pulse" : ""}`}
              style={{ width: unavailable ? "0%" : percent === undefined ? "100%" : `${percent}%` }}
            />
          </div>
        )}
        <p
          className={`mt-1.5 text-xs break-words ${failed ? "text-destructive" : "text-muted-foreground"}`}
        >
          {label}
        </p>
      </div>
      {failed && retry && (
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="size-11 rounded-full"
          aria-label={`Retry ${item.name} for ${bot.name}`}
          onClick={retry}
        >
          <RotateCwIcon />
        </Button>
      )}
    </div>
  )
}

export function DownloadList({
  rows,
  loading,
  unavailable,
}: {
  rows: DownloadRow[]
  loading?: boolean
  unavailable?: boolean
}) {
  const active = rows.filter(({ job }) => job.state === "adding")
  const failed = rows.filter(({ job }) => job.state === "failed")
  const added = rows.filter(({ job }) => job.state === "added")
  const section = (title: string, entries: DownloadRow[]) =>
    entries.length > 0 && (
      <section className="space-y-1">
        <h2 className="text-lg font-semibold">
          {title}{" "}
          <span className="ml-1 text-sm font-normal text-muted-foreground tabular-nums">
            {entries.length}
          </span>
        </h2>
        <div className="divide-y divide-border">
          {entries.map((row) => (
            <Download key={row.key} row={row} />
          ))}
        </div>
      </section>
    )
  return (
    <div className="flex flex-col gap-7">
      {unavailable && (
        <p role="status" className="text-sm text-muted-foreground">
          Some hosts couldn’t be reached.
        </p>
      )}
      {section("Downloading", active)}
      {section("Failed", failed)}
      {section("Recently installed", added)}
      {!rows.length &&
        (loading && !unavailable ? (
          <Skeleton count={3} label="Checking downloads" />
        ) : (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ArrowDownToLineIcon className="size-6" />
            </div>
            <p className="font-medium">{unavailable ? "Downloads unavailable" : "No downloads"}</p>
          </div>
        ))}
    </div>
  )
}
