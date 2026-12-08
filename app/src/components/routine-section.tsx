/**
 * One bot's routines, drawn: its jobs and their runs, and the states its own read can be in — loading,
 * plugin missing, refused, empty. It takes the bot, the read held for it and the jobs the screen's
 * pill keeps, and draws nothing else: the page around it owns the bar, the pills and the read.
 *
 * Each state is drawn where this bot's cards would be, so one bot's refusal, missing plugin or empty
 * list never stands in another section's place. A read that failed over jobs an earlier answer landed
 * keeps drawing those cards and says a quiet line above them: the refusal is not swallowed, and the
 * evidence of a job is still worth more than the words of a refresh that could not be answered.
 *
 * The card is `RoutineCard`, the routines screen's own, so a routine reads the same way wherever a
 * reader meets it.
 */
import { useEffect, useRef } from "react"
import { useNavigate } from "react-router"
import { PlusIcon } from "lucide-react"

import { botNewRoutinePath } from "@/lib/bot-tabs"
import { CopyBlock } from "@/components/copy-block"
import { RoutineCard } from "@/components/routine-card"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { emptyRoutines } from "@/lib/cron"
import type { Profile } from "@/lib/db"
import { usePluginFeatureOn } from "@/lib/features"
import { useChanges } from "@/lib/live"
import type { RoutineRead } from "@/lib/routine-reads"
import type { CronJob } from "@/lib/hermes"
import { INSTALL_PLUGIN } from "@/lib/repo"

function PluginMissing() {
  return (
    <Card className="gap-3 rounded-3xl px-4 py-4">
      <p className="text-sm">
        Routines need the Gots plugin on this Hermes server. Install it from the Hermes CLI:
      </p>
      <CopyBlock label="Copy install commands" text={INSTALL_PLUGIN} />
    </Card>
  )
}

/** A read that failed, in the host's own words, where this bot's cards would stand. */
function Refused({ words }: { words: string }) {
  return (
    <Card className="gap-1 rounded-3xl px-4 py-4">
      <p className="text-sm">{words}</p>
      {/* One bar reads every bot again, this one among them, so the words name what the reader's
          Refresh does for the section they are standing in. */}
      <p className="text-xs text-muted-foreground">Refresh reads this bot again.</p>
    </Card>
  )
}

export function RoutineSection({
  profile,
  read,
  jobs,
  onChanged,
}: {
  profile: Profile
  /** The page's read of this bot's routines, and the words its failure is drawn in. */
  read?: RoutineRead
  /** The jobs the screen's pill keeps, already narrowed to this bot. */
  jobs: readonly CronJob[]
  /** The read asked again, after a card's control wrote to the host. */
  onChanged: () => void
}) {
  const navigate = useNavigate()
  // A routine's screen writes through the plugin's own route, so a host whose plugin doesn't advertise
  // it offers no Edit at all rather than a control that could only fail. Asked once for the section,
  // where every card used to ask it for itself.
  const canEdit = usePluginFeatureOn(profile, "routine_edit")
  // A host streams a cron change when a job of its moves — a manual run starting, a run ending, a
  // job paused from another device — and this section reads its bot again on the news, so a run the
  // reader started draws its own result rather than a moment guessed at afterwards.
  const cron = useChanges("cron", profile)
  const heard = useRef(cron)
  useEffect(() => {
    if (cron === heard.current) return
    heard.current = cron
    onChanged()
  }, [cron, onChanged])

  return (
    <div className="flex flex-col gap-3">
      {jobs.length === 0 ? (
        // This bot's own answer, in place of its cards: a host with no plugin, one that refused the
        // read, and one that answered with an empty list each say their own thing here. Nothing is
        // said before an answer lands, and a bot whose pill keeps none of its jobs is not drawn at
        // all, so an empty set here is always the bot's own answer.
        read?.pluginMissing ? (
          <PluginMissing />
        ) : read?.error ? (
          <Refused words={read.error} />
        ) : read ? (
          <div className="flex flex-col items-start gap-3 px-1 py-2">
            {/* A bot with no jobs at all says what All says: no pill is what emptied it. */}
            <p className="text-sm text-muted-foreground">{emptyRoutines("all")}</p>
            <Button
              variant="outline"
              className="h-11 rounded-full"
              onClick={() => navigate(botNewRoutinePath(profile.id))}
            >
              <PlusIcon data-icon="inline-start" />
              New routine
            </Button>
          </div>
        ) : (
          <p className="flex items-center gap-2 px-1 py-2 text-sm text-muted-foreground">
            <Spinner className="size-4" /> Loading routines…
          </p>
        )
      ) : (
        <>
          {/* A ledger the host couldn't answer for: the jobs half still landed, so the cards stand
              and one quiet line says only the run history is missing. */}
          {read?.ledger === "failed" && (
            <p className="col-span-full px-1 text-xs text-muted-foreground">
              Run history isn't available from this host.
            </p>
          )}
          {/* A refresh the host refused over jobs an earlier answer landed: the cards are still the
              best evidence the section has, so they stay, and one quiet line says the read failed. */}
          {read?.error && (
            <p className="col-span-full px-1 text-xs text-muted-foreground">
              Couldn't read this bot just now. Showing what it last said.
            </p>
          )}
          {/* A bot's routines sit side by side once the screen is wide enough: one column on a
              phone and two from a tablet up. Two is as wide as a card takes before its name and its
              bars read worse than a column does. */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {jobs.map((job) => (
              <RoutineCard
                key={job.id}
                profile={profile}
                job={job}
                runs={read?.cron?.runs[job.id] ?? []}
                canEdit={canEdit}
                now={read?.syncedAt ?? 0}
                onChanged={onChanged}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
