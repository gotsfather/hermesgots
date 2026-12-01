import { formatDuration } from "./format.ts"

import type { CanvasBuildStep } from "./canvases.ts"

export const PHASE_WORDS: Record<string, string> = {
  planning: "Planning",
  waiting: "Waiting",
  building: "Building",
  checking: "Checking",
  publishing: "Publishing",
}

const FLAG_WORDS: Record<string, string> = {
  passing: "Checks passed",
  failing: "Checks failed",
  unchecked: "Not checked",
}

const ENDED = new Set(["published", "failed", "stopped"])

export function phaseWord(phase: string) {
  return PHASE_WORDS[phase] ?? "Working"
}

/** What a version's checks said, in the words a build's row or a visit's mark reads it with. */
export function flagWords(flag: string) {
  return FLAG_WORDS[flag]
}

export function atWork(build: { phase: string }) {
  return !ENDED.has(build.phase)
}

/** Whether the lane draws a build as busy: at work, and not waiting on the reader's approval. */
export function pulsing(build: { phase: string }) {
  return atWork(build) && build.phase !== "waiting"
}

/** Whether a build ended without publishing, which is what Try again is offered on. */
export function endedBadly(build: { phase: string }) {
  return build.phase === "failed" || build.phase === "stopped"
}

/** The visit a build is in now: the one the record has not closed. */
export function visitInProgress<Visit extends { endedAt?: number }>(build: { steps?: Visit[] }) {
  return build.steps?.findLast((visit) => visit.endedAt === undefined)
}

export function visitWords(visit: CanvasBuildStep) {
  const words = [phaseWord(visit.phase)]
  const flag = visit.flag ? flagWords(visit.flag) : undefined
  if (flag) words.push(flag)
  if (visit.endedAt !== undefined) words.push(formatDuration(visit.endedAt - visit.startedAt))
  return words.join(" · ")
}

/**
 * What a build's one row says: what it is doing while it works — the host's own activity line — and
 * once it has ended, the version it published, or that it answered when it published none. A build
 * that failed or was stopped says so rather than claiming a version.
 */
export function rowWords(build: { phase: string; activity?: string; version?: number }) {
  if (atWork(build)) return build.activity ?? phaseWord(build.phase)
  if (build.phase === "failed") return "Failed"
  if (build.phase === "stopped") return "Stopped"
  return build.version ? `Version ${build.version} published` : "Answered"
}

/**
 * The visits a build's lane draws as rows: every one but a wait, since a build waiting on the reader
 * does no work and the plan's own card in the composer's place says what it waits on. Absent where
 * the record predates visits, which draws the build's one row instead.
 */
export function laneSteps<Visit extends { phase: string }>(build: { steps?: Visit[] }) {
  const kept = build.steps?.filter((visit) => visit.phase !== "waiting")
  return kept?.length ? kept : undefined
}

export function stepsWords(count: number) {
  return count === 1 ? "1 step" : `${count} steps`
}

/** What a version the lane keeps a line for says: the version it made, and what it was (ADR 0177,
 * 0181). A restore and a Gallery update are the same sentence with one clause swapped. */
export function versionWords(
  row:
    | { version: number; kind: "restore"; restoredFrom: number }
    | { version: number; kind: "update"; updatedTo: string },
) {
  return row.kind === "restore"
    ? `Version ${row.version} · restored from version ${row.restoredFrom}`
    : `Version ${row.version} · updated from the Gallery to ${row.updatedTo}`
}
