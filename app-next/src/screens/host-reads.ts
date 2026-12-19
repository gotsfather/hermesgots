/**
 * The host reads the Projects and Code places share: the clock their days are told by, the server's
 * projects, the sessions' pull requests and a read asked once per key while its feature is offered.
 */
import { useEffect, useEffectEvent, useState } from "react"

import type { Conversation } from "@/lib/db"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { readAnswer } from "@/lib/host-answers"
import type { HostConnection } from "@/lib/plugin-info"
import { DONE_WINDOW_MS, type HostProject, type PullRequest } from "@/lib/project-board"
import { listProjects, readSessionPrs } from "@/lib/projects-host"
import { mayAsk } from "@/lib/reach"
import { useReach } from "@/lib/use-reach"

/** How often the list is read again: soon while a project clones, now and then otherwise. */
const CLONING_MS = 3_000
const LIST_MS = 30_000
const PRS_MS = 60_000

/** The server's projects, read again soon while one clones and now and then otherwise — and not at
 *  all while this device has no network, which is what opening the app on a plane looks like. */
export function useProjectList(host: HostConnection | undefined, offered: boolean, key: string) {
  const [held, setHeld] = useState<{ key: string; projects?: HostProject[]; failed?: boolean }>()
  const [round, setRound] = useState(0)
  const mine = held?.key === key ? held : undefined
  const cloning = Boolean(mine?.projects?.some((p) => p.status === "cloning"))
  // A device with no network asks nothing, and the answer coming back asks at once.
  const reach = useReach(host)
  const asking = host ? mayAsk(reach) : false
  useEffect(() => {
    if (!host || !offered || !asking) return
    const controller = new AbortController()
    listProjects(
      host,
      AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
    ).then(
      (projects) => !controller.signal.aborted && setHeld({ key, projects }),
      // A failed read keeps what the screen already shows.
      () =>
        !controller.signal.aborted &&
        setHeld((was) => ({
          key,
          projects: was?.key === key ? was.projects : undefined,
          failed: true,
        })),
    )
    return () => controller.abort()
  }, [host, offered, key, round, asking])
  useEffect(() => {
    if (!host || !offered || !asking) return
    const timer = setTimeout(() => setRound((n) => n + 1), cloning ? CLONING_MS : LIST_MS)
    return () => clearTimeout(timer)
  }, [host, offered, cloning, round, asking])
  return {
    projects: mine?.projects,
    failed: Boolean(mine?.failed),
    reread: () => setRound((n) => n + 1),
  }
}

/**
 * The pull requests of the sessions a board draws, in one read: those still open, and those that
 * changed within Done's week. A session the host couldn't answer for keeps what this device holds.
 */
export function useSessionPrs(
  host: HostConnection | undefined,
  offered: boolean,
  sessions: Conversation[],
  now: number,
) {
  const ids = sessions
    .filter((c) => !c.resolvedAt || now - c.updatedAt < DONE_WINDOW_MS)
    .map((c) => c.hermesSessionId)
    .sort()
  const asked = ids.join("\n")
  const [held, setHeld] = useState<Record<string, PullRequest[]>>({})
  const [round, setRound] = useState(0)
  // As the project list: no poll while this device has no network, and one as soon as it has.
  const asking = mayAsk(useReach(host))
  useEffect(() => {
    if (!host || !offered || !asked || !asking) return
    const controller = new AbortController()
    const read = () =>
      readSessionPrs(
        host,
        asked.split("\n"),
        AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
      ).then(
        (prs) => !controller.signal.aborted && setHeld((was) => ({ ...was, ...prs })),
        () => {},
      )
    void read()
    const timer = setInterval(() => void read(), PRS_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [host, offered, asked, round, asking])
  return { held, reread: () => setRound((n) => n + 1) }
}

/**
 * A read of the host's, asked once per key while its feature is offered, and answered from the copy
 * this device keeps when the host cannot be asked (ADR 0292).
 */
export function useHostRead<T>(
  host: HostConnection | undefined,
  offered: boolean,
  read: (host: HostConnection, signal: AbortSignal) => Promise<T>,
  key: string,
  cache: { kind: string; item: string },
) {
  const [held, setHeld] = useState<{ key: string; value?: T; failed?: boolean }>()
  const ask = useEffectEvent((h: HostConnection, signal: AbortSignal) => read(h, signal))
  const { kind, item } = cache
  useEffect(() => {
    if (!host || !offered) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])
    readAnswer(host.baseUrl, kind, item, () => ask(host, signal)).then(
      ({ value }) => !controller.signal.aborted && setHeld({ key, value }),
      () => !controller.signal.aborted && setHeld({ key, failed: true }),
    )
    return () => controller.abort()
  }, [host, offered, key, kind, item])
  const mine = held?.key === key ? held : undefined
  return { value: mine?.value, failed: Boolean(mine?.failed) }
}
