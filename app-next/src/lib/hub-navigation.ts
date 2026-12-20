import { useLayoutEffect, useRef } from "react"
import { useLocation, useNavigate, useNavigationType, type NavigateOptions } from "react-router"

import { noteHistoryLocation, skipNextHistoryPop } from "./history-motion"
import { leaveOverlays } from "./overlay-back"

interface Trail {
  root: string
  depth: number
  backTo?: string
}
interface Target {
  to: string
  state?: unknown
  root: string
  resolve?: () => void
}
const trailOf = (state: unknown): Trail | undefined => {
  const trail = (state as { hubTrail?: Trail } | null)?.hubTrail
  return trail &&
    typeof trail.root === "string" &&
    Number.isSafeInteger(trail.depth) &&
    trail.depth >= 0
    ? trail
    : undefined
}
const stateWith = (state: unknown, trail: Trail) => ({
  ...(state as Record<string, unknown> | null),
  hubTrail: trail,
})

/** Page visits live on their history entries, so reload and Forward keep the same way back. */
export function useHubNavigation(root: string, label: string) {
  const location = useLocation()
  const navigate = useNavigate()
  const navType = useNavigationType()
  const previous = useRef<{ trail: Trail; label: string } | undefined>(undefined)
  const pending = useRef<Target | undefined>(undefined)
  const landing = useRef<(() => void) | undefined>(undefined)
  const trail = trailOf(location.state)
  const path = location.pathname + location.search + location.hash

  useLayoutEffect(() => {
    noteHistoryLocation(location.pathname + location.search)
    const held = trailOf(location.state)
    if (!held) {
      const before = previous.current
      if (before && navType !== "POP") {
        const adopted =
          navType === "REPLACE"
            ? before.trail
            : {
                root: before.trail.root,
                depth: before.trail.depth + 1,
                backTo: before.label,
              }
        void navigate(path, { replace: true, state: stateWith(location.state, adopted) })
        return
      }
      if (!pending.current && path !== root)
        pending.current = { to: path, state: location.state, root }
      void navigate(root, { replace: true, state: stateWith(null, { root, depth: 0 }) })
      return
    }
    const target = pending.current
    if (target && held.depth === 0) {
      if (path !== target.root) {
        void navigate(target.root, {
          replace: true,
          state: stateWith(null, { root: target.root, depth: 0 }),
        })
        return
      }
      pending.current = undefined
      if (target.to !== target.root) {
        landing.current = target.resolve
        void navigate(target.to, {
          state: stateWith(target.state, {
            root: target.root,
            depth: 1,
            backTo: "Main chat",
          }),
        })
      } else target.resolve?.()
      return
    }
    landing.current?.()
    landing.current = undefined
  }, [
    location.key,
    location.pathname,
    location.search,
    location.state,
    navigate,
    navType,
    path,
    root,
  ])
  useLayoutEffect(() => {
    if (trail) previous.current = { trail, label }
  }, [trail, label])

  const visit = (to: string, options: NavigateOptions = {}) => {
    const commit = () => {
      const held = trail ?? { root, depth: 0 }
      void navigate(to, {
        ...options,
        state: stateWith(options.state, {
          root: held.root,
          depth: held.depth + (options.replace ? 0 : 1),
          backTo: options.replace ? held.backTo : label,
        }),
      })
    }
    const leaving = leaveOverlays()
    if (leaving) void leaving.then(commit)
    else commit()
  }
  const back = () => {
    const commit = () =>
      new Promise<void>((resolve) => {
        landing.current = resolve
        void navigate(-1)
      })
    const leaving = leaveOverlays()
    return leaving ? leaving.then(commit) : commit()
  }
  const fromRoot = (to: string, state?: unknown, nextRoot = root) => {
    const commit = () =>
      new Promise<void>((resolve) => {
        if (pending.current) {
          pending.current.resolve?.()
          pending.current = { to, state, root: nextRoot, resolve }
          return
        }
        pending.current = { to, state, root: nextRoot, resolve }
        if (trail?.depth) {
          skipNextHistoryPop()
          void navigate(-trail.depth)
        } else {
          pending.current = undefined
          if (path === nextRoot) {
            if (to === nextRoot) return resolve()
            landing.current = resolve
            void navigate(to, {
              state: stateWith(state, { root: nextRoot, depth: 1, backTo: "Main chat" }),
            })
          } else {
            pending.current = { to, state, root: nextRoot, resolve }
            void navigate(nextRoot, {
              replace: true,
              state: stateWith(null, { root: nextRoot, depth: 0 }),
            })
          }
        }
      })
    const leaving = leaveOverlays()
    return leaving ? leaving.then(commit) : commit()
  }
  return { visit, back, fromRoot, backTo: trail?.backTo ?? "Main chat" }
}
