/**
 * One project's row, as the Projects list draws it: ready, with the repos it names and the page it
 * opens; cloning, saying how far it has got with the cancel that drops it; and failed, with the
 * host's own reason in the warning tone. Its own module because a row outlives the list that holds
 * it — the band, the Archive group and anything that lists projects draw the same three shapes, and
 * a change to one of them belongs in a file about rows rather than in a screen about lists. An
 * at-rest row and a cloning one both wear the app's grey disc, as a chat's and a session's do: a
 * clone's spinner is what says it is in flight, so only a failure changes the tone.
 */
import { useState } from "react"
import { FolderGit2Icon, FolderIcon, XIcon } from "lucide-react"

import { ItemRow, pinnedLine } from "@/components/item-list"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { deleteProject } from "@/lib/hermes"
import type { FeaturePane } from "@/lib/pane"
import { projectWhen, reposOf, type ProjectRow } from "@/lib/project-list"
import { CLONE_FAILED, cloneLine } from "@/lib/projects"
import { tell } from "@/lib/tell"

/** A project the host is still making, or one whose clone failed: no page to open while it clones. */
function CloneItem({
  row,
  pane,
  onChanged,
}: {
  row: ProjectRow
  pane?: FeaturePane
  onChanged: () => void
}) {
  const { profile, project } = row
  const [busy, setBusy] = useState(false)
  const failed = project.status === "failed"
  const cancel = async () => {
    setBusy(true)
    try {
      await deleteProject(profile, project.id)
    } catch (reason) {
      tell.error(reason instanceof Error ? reason.message : "Couldn't update the project.")
    }
    setBusy(false)
    onChanged()
  }
  if (failed) {
    const key = `${profile.id}/${project.id}`
    return (
      <ItemRow
        icon={<FolderGit2Icon />}
        tone="warning"
        botId={profile.botId}
        title={project.name}
        warn
        line={<span className="truncate">{project.error ?? CLONE_FAILED}</span>}
        selected={pane?.selected === key}
        link={{
          to: `/projects/${key}`,
          replace: Boolean(pane?.open),
          state: { project },
        }}
      />
    )
  }
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <ItemRow
          icon={<Spinner />}
          tone="muted"
          botId={profile.botId}
          title={project.name}
          line={<span className="truncate">{cloneLine(project)}</span>}
        />
      </div>
      <Button
        variant="ghost"
        size="icon-lg"
        className="size-11 rounded-full"
        disabled={busy}
        onClick={() => void cancel()}
        aria-label={`Cancel ${project.name}`}
      >
        <XIcon />
      </Button>
    </div>
  )
}

/** One project's row: the three shapes above, from the row `project-list.ts` builds. */
export function ProjectRowItem({
  row,
  now,
  pane,
  onChanged,
}: {
  row: ProjectRow
  now: number
  pane?: FeaturePane
  onChanged: () => void
}) {
  const { profile, project, at } = row
  if (project.status !== "ready") return <CloneItem row={row} pane={pane} onChanged={onChanged} />
  const repos = reposOf(project)
  const key = `${profile.id}/${project.id}`
  return (
    <ItemRow
      icon={repos.git ? <FolderGit2Icon /> : <FolderIcon />}
      tone="muted"
      botId={profile.botId}
      title={project.name}
      when={at > 0 ? projectWhen(at, now) : undefined}
      line={pinnedLine(Boolean(project.pinnedAt), repos.names)}
      selected={pane?.selected === key}
      link={{ to: `/projects/${key}`, replace: Boolean(pane?.open), state: { project } }}
    >
      {project.description && (
        <span className="mt-1 truncate text-sm text-muted-foreground">{project.description}</span>
      )}
    </ItemRow>
  )
}
