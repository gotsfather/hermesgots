/**
 * What Hermes says about an approval before the answer: why it asked, which machine runs the
 * command, what that machine can reach, and what a connector call will do.
 *
 * Hermes builds this context on the approval gate (`approval/gate.py`) from facts in
 * `approval/boundary.py` and `tools/connectors/effects.py`, and its authority prompt redacts the
 * command, description and why through `gateway/run.py`'s `_redact_approval_command` and the
 * effect through `tools/connectors/effects.py`'s `redact_effect` before the prompt is sent. Every
 * field is optional: a host older than Hermes v1.0.8 sends none of them, and the card draws as it
 * always did. The parsers keep only the shapes and words the card can say, so a field this build
 * does not know is absent.
 */

export interface ApprovalBoundary {
  host?: string
  availability?: string
  mounts?: { scope?: string; paths?: string[]; hostAccess?: boolean }
  network?: { policy?: string }
}

export interface ApprovalEffect {
  action?: string
  recipients?: string[]
  account?: string
  reversible?: boolean
  unreadable?: string[]
}

/** The context lines a card draws for one approval, each absent where the host said nothing. */
export interface ApprovalLines {
  /** Where the command runs, when it is not the agent's own machine. */
  where?: string
  /** What the command can reach: its files and its network. */
  reach?: string
  /** What a connector call will do: action, recipients, account and whether it can be undone. */
  effect?: string
  /** The machine the command asked for is not connected right now. */
  unavailable?: string
}

const held = (raw: unknown): Record<string, unknown> | undefined =>
  raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : undefined

const text = (raw: unknown) => (typeof raw === "string" && raw.trim() ? raw.trim() : undefined)

const strings = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? raw.filter((one): one is string => typeof one === "string" && one.trim() !== "")
    : []

export function parseBoundary(raw: unknown): ApprovalBoundary | undefined {
  const body = held(raw)
  if (!body) return undefined
  const boundary: ApprovalBoundary = {}
  const host = text(body.host)
  if (host) boundary.host = host
  const availability = text(body.availability)
  if (availability) boundary.availability = availability
  const mounts = held(body.mounts)
  if (mounts) {
    const kept: NonNullable<ApprovalBoundary["mounts"]> = {}
    const scope = text(mounts.scope)
    if (scope) kept.scope = scope
    const paths = strings(mounts.paths)
    if (paths.length) kept.paths = paths
    if (mounts.host_access === true) kept.hostAccess = true
    if (kept.scope || kept.paths || kept.hostAccess) boundary.mounts = kept
  }
  const network = held(body.network)
  if (network) {
    const policy = text(network.policy)
    if (policy) boundary.network = { policy }
  }
  return boundary.host || boundary.availability || boundary.mounts || boundary.network
    ? boundary
    : undefined
}

export function parseEffect(raw: unknown): ApprovalEffect | undefined {
  const body = held(raw)
  if (!body) return undefined
  const effect: ApprovalEffect = {}
  const action = text(body.action)
  if (action) effect.action = action
  const recipients = strings(body.recipients)
  if (recipients.length) effect.recipients = recipients
  const account = text(body.account)
  if (account) effect.account = account
  if (typeof body.reversible === "boolean") effect.reversible = body.reversible
  const unreadable = strings(body.unreadable)
  if (unreadable.length) effect.unreadable = unreadable
  return Object.keys(effect).length ? effect : undefined
}

const RUNS_ON: Record<string, string> = {
  device: "Runs on your computer",
  ssh: "Runs on the agent’s SSH host",
  docker: "Runs in the agent’s Docker container",
  modal: "Runs in the agent’s cloud sandbox",
  managed_modal: "Runs in the agent’s cloud sandbox",
  daytona: "Runs in the agent’s cloud sandbox",
  vercel_sandbox: "Runs in the agent’s cloud sandbox",
}

function whereOf(runsOn: string | undefined): string | undefined {
  if (!runsOn || runsOn === "local") return undefined
  return RUNS_ON[runsOn] ?? `Runs in the agent’s ${runsOn} environment`
}

function filesOf(mounts: ApprovalBoundary["mounts"]): string | undefined {
  if (!mounts?.scope) return undefined
  let files: string
  if (mounts.scope === "host") files = "the host’s files"
  else if (mounts.scope === "device") files = "your computer’s files"
  else if (mounts.scope === "listed") {
    const paths = mounts.paths ?? []
    if (!paths.length) files = "no folders"
    else {
      const more = paths.length - 3
      files = paths.slice(0, 3).join(", ") + (more > 0 ? ` +${more} more` : "")
    }
  } else files = "unknown"
  return mounts.hostAccess ? `${files} (host access)` : files
}

const NETWORK: Record<string, string> = {
  off: "off",
  on: "on",
  unrestricted: "unrestricted",
  unknown: "unknown",
}

function reachOf(boundary: ApprovalBoundary | undefined): string | undefined {
  if (!boundary) return undefined
  const parts: string[] = []
  const files = filesOf(boundary.mounts)
  if (files) parts.push(`Files: ${files}`)
  const policy = boundary.network?.policy
  if (policy) parts.push(`Network: ${NETWORK[policy] ?? policy}`)
  return parts.length ? parts.join(" · ") : undefined
}

function effectOf(effect: ApprovalEffect | undefined): string | undefined {
  if (!effect?.action) return undefined
  // An action this build does not know keeps the host's own verb rather than becoming a send.
  const known: Record<string, string> = {
    send: "Sends to",
    draft: "Draft for",
    delete: "Deletes in",
  }
  const lead = known[effect.action] ?? effect.action
  let who = effect.recipients?.length ? effect.recipients.join(", ") : "recipients not read"
  if (effect.unreadable?.length) who += ` (+${effect.unreadable.length} not read)`
  const as = effect.account ? ` as ${effect.account}` : ""
  const undo =
    effect.reversible === true
      ? " · can be undone"
      : effect.reversible === false
        ? " · can’t be undone"
        : ""
  return `${lead} ${who}${as}${undo}`
}

/** The context lines for one approval prompt, from the fields the host sent with it. */
export function approvalLines(input: {
  runsOn?: string
  boundary?: ApprovalBoundary
  effect?: ApprovalEffect
}): ApprovalLines {
  const lines: ApprovalLines = {}
  const where = whereOf(input.runsOn)
  if (where) lines.where = where
  const reach = reachOf(input.boundary)
  if (reach) lines.reach = reach
  const effect = effectOf(input.effect)
  if (effect) lines.effect = effect
  if (input.boundary?.availability === "unavailable") {
    lines.unavailable = "That machine is unavailable right now"
  }
  return lines
}
