import type { Conversation } from "@/lib/db"

/**
 * The project folder paths a Code session was started in, carried to its first workspace call.
 *
 * The choice belongs to this device's record of the start screen, so it is asked for while the host
 * has made no worktree and never after: from the first turn on, the trees the host made are the
 * session's set, and a list re-asked every turn would put back a tree for a repository the reader
 * left out. Import-free but for the type, so `scripts/test-session-start.mjs` runs it as a pure rule.
 */
export function startReposOf(
  conversation: Pick<Conversation, "startRepos" | "worktree">,
): string[] | undefined {
  return conversation.worktree ? undefined : conversation.startRepos
}
