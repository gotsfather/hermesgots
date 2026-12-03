/**
 * One session's row: the Code screen's own list draws it, and so does any screen that lists a
 * project's sessions. It draws what the row knows and nothing about the list it stands in — the
 * screen passes whether the project's name belongs on the line, which pane it selects by, and the
 * read mark — so one row reads the same wherever it is drawn.
 *
 * The row's link is Code's own (`/c/<id>`), whichever screen drew it: a session opened from another
 * screen's list still opens its chat.
 */
import {
  ArchiveXIcon,
  CheckIcon,
  CircleAlertIcon,
  CodeXmlIcon,
  GitPullRequestArrowIcon,
  LockIcon,
} from "lucide-react"

import { ItemRow, pinnedLine } from "@/components/item-list"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import type { SessionRow } from "@/lib/code"
import { closedAs } from "@/lib/code-filter"
import type { Conversation } from "@/lib/db"
import { useDraft } from "@/lib/drafts"
import { formatWhen } from "@/lib/format"
import type { HermesProject } from "@/lib/hermes"
import type { FeaturePane } from "@/lib/pane"
import { folderName } from "@/lib/project-list"
import { hasNews, lastActivityAt, rowTone, type SessionState } from "@/lib/session-work"
import { reasonText, type WaitingReason } from "@/lib/waiting"

const names = new Intl.ListFormat(undefined, { type: "conjunction" })

function StateIcon({ state }: { state: SessionState }) {
  if (state === "working") return <Spinner />
  if (state === "waiting") return <CircleAlertIcon />
  if (state === "resolved") return <CheckIcon />
  if (state === "discarded") return <ArchiveXIcon />
  return <CodeXmlIcon />
}

/** The repos a session works in that were removed from its project, which makes it read-only. */
function removedRepos(c: Conversation, project: HermesProject | undefined) {
  if (project?.status !== "ready") return []
  // Named as the plugin names a folder: by GitHub origin, else by label, else by the folder's name.
  const current = new Set(project.folders.filter((f) => f.git).map(folderName))
  return (c.worktree?.repos ?? []).map((r) => r.name).filter((name) => !current.has(name))
}

/** One Code row's body, exported so a component test can draw it over a seeded device. */
export function SessionItem({
  row,
  botId,
  showProject,
  pane,
  now,
  waiting,
  readPoint,
}: {
  row: SessionRow
  botId?: string
  /** Every project's sessions are listed, so each says which it belongs to. */
  showProject: boolean
  pane?: FeaturePane
  now: number
  /** Why the server says the session waits on the user, if it does. */
  waiting?: WaitingReason
  /**
   * The item's read point: newer activity dots the row, and one read nowhere
   * shows no dot.
   */
  readPoint?: number
}) {
  const { c: session, state, prTick, project } = row
  const activity = lastActivityAt(session)
  const removed = removedRepos(session, project)
  const draft = useDraft(session.id)
  // The line says why the row waits only while its claim is a wait: a run the host reports as
  // working has moved past whatever a poll said before it started.
  const wait = state === "waiting" && waiting ? reasonText(waiting) : undefined
  const detail = removed.length
    ? `${names.format(removed)} removed`
    : (wait ?? session.worktree?.branch ?? draft)
  const line = [showProject ? project?.name : undefined, detail].filter(Boolean).join(" · ")
  return (
    <ItemRow
      icon={
        removed.length && state !== "working" ? (
          <LockIcon />
        ) : prTick ? (
          <GitPullRequestArrowIcon />
        ) : (
          <StateIcon state={state} />
        )
      }
      tone={rowTone(session, row)}
      unread={!closedAs(session) && hasNews(activity, readPoint)}
      botId={botId}
      title={session.title}
      badge={
        session.afk ? (
          <Badge data-afk className="bg-primary/10 text-primary">
            AFK
          </Badge>
        ) : undefined
      }
      when={formatWhen(activity, now)}
      line={pinnedLine(Boolean(session.pinned), line)}
      selected={session.id === pane?.selected}
      link={{ to: `/c/${session.id}`, replace: Boolean(pane?.open), state: { code: true } }}
    />
  )
}
