/**
 * The Projects list's row, drawn wherever a project is listed: the Projects screen's own list, and
 * the sheet a Code session picks its project in. A project still cloning says how far it has got and
 * offers its cancel; one whose clone failed says why; a ready one names its repositories and opens
 * its page, or, where the list is picking rather than opening, is the pick itself.
 */
import { useState } from "react"
import { FolderGit2Icon, FolderIcon, XIcon } from "lucide-react"

import { ItemRow, pinnedLine } from "@/components/item-list"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { Profile } from "@/lib/db"
import { formatDate, formatRelative } from "@/lib/format"
import { deleteProject, type HermesProject } from "@/lib/hermes"
import type { FeaturePane } from "@/lib/pane"
import { CLONE_FAILED, cloneLine } from "@/lib/projects"
import { tell } from "@/lib/tell"
import { folderName } from "@/lib/workspace"

const DAY_MS = 86_400_000

/** One project, as the list draws it: whose bot it is, the project, and when it was last worked on. */
export interface ProjectRow {
  key: string
  profile: Profile
  project: HermesProject
  at: number
}

/** The project's git repos (its folders when none is a repo). */
function repoLine(project: HermesProject) {
  const repos = project.folders.filter((folder) => folder.git)
  return {
    git: repos.length > 0,
    names: (repos.length ? repos : project.folders).map(folderName).join(", "),
  }
}

function formatWhen(at: number, now: number) {
  if (now - at < DAY_MS) return formatRelative(at, now)
  return formatDate(at)
}

function CloneItem({
  row,
  pane,
  onChanged,
  onOpen,
  locked,
}: {
  row: ProjectRow
  pane?: FeaturePane
  onChanged: () => void
  onOpen?: () => void
  /** A list that only picks: the row takes no press, and offers no way to a project's page. */
  locked?: boolean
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
    // A failed project has a page to read but nothing to start, so a picking list gives it no press.
    const link = { to: `/projects/${key}`, replace: Boolean(pane?.open), state: { project } }
    return (
      <ItemRow
        icon={<FolderGit2Icon />}
        tone="warning"
        botId={profile.botId}
        title={project.name}
        warn
        line={<span className="truncate">{project.error ?? CLONE_FAILED}</span>}
        selected={pane?.selected === key}
        disabled={locked}
        link={onOpen || locked ? undefined : link}
      />
    )
  }
  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <ItemRow
          icon={<Spinner />}
          tone="success"
          botId={profile.botId}
          title={project.name}
          line={<span className="truncate">{cloneLine(project)}</span>}
          disabled={locked}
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

export function ProjectItem({
  row,
  now,
  pane,
  onChanged,
  onOpen,
  blocked,
  picking,
}: {
  row: ProjectRow
  now: number
  pane?: FeaturePane
  onChanged: () => void
  /** The press a picking list makes, in place of the walk to the project's page. */
  onOpen?: () => void
  /** Why this project can't start a session here: its line says so, and it takes no press. */
  blocked?: string
  /** A list that only picks gives no way to a project's page, so a row it can't pick takes no press. */
  picking?: boolean
}) {
  const { profile, project, at } = row
  if (project.status !== "ready")
    return (
      <CloneItem row={row} pane={pane} onChanged={onChanged} onOpen={onOpen} locked={picking} />
    )
  const repos = repoLine(project)
  const key = `${profile.id}/${project.id}`
  const link = { to: `/projects/${key}`, replace: Boolean(pane?.open), state: { project } }
  return (
    <ItemRow
      icon={repos.git ? <FolderGit2Icon /> : <FolderIcon />}
      botId={profile.botId}
      title={project.name}
      when={at > 0 ? formatWhen(at, now) : undefined}
      line={
        blocked ? (
          <span className="truncate">{blocked}</span>
        ) : (
          pinnedLine(Boolean(project.pinnedAt), repos.names)
        )
      }
      warn={Boolean(blocked)}
      selected={pane?.selected === key}
      disabled={Boolean(blocked)}
      link={onOpen || blocked ? undefined : link}
      onOpen={blocked ? undefined : onOpen}
    >
      {project.description && (
        <span className="mt-1 truncate text-sm text-muted-foreground">{project.description}</span>
      )}
    </ItemRow>
  )
}
