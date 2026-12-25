import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)
const GIT_TIMEOUT_MS = 30_000

/** Strips inherited `GIT_*` hook variables so calls act only on the explicit repo `cwd`. */
export function sanitizedGitEnv(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(baseEnv)) {
    if (!key.startsWith("GIT_")) out[key] = value
  }
  return out
}

export async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd,
    env: sanitizedGitEnv(),
    timeout: GIT_TIMEOUT_MS,
  })
  return stdout.trim()
}

export function slugify(input: string, fallback = "session"): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "")
  return slug || fallback
}

export function isGitRepo(folderPath: string): boolean {
  // A linked worktree uses a `.git` file rather than a directory.
  return existsSync(path.join(folderPath, ".git"))
}

export async function detectBaseBranch(repoRoot: string): Promise<string | null> {
  try {
    const ref = await runGit(repoRoot, [
      "symbolic-ref",
      "--short",
      "-q",
      "refs/remotes/origin/HEAD",
    ])
    if (ref) return ref.startsWith("origin/") ? ref.slice("origin/".length) : ref
  } catch {
    // Fall back to checked-out branch.
  }
  try {
    const branch = await runGit(repoRoot, ["branch", "--show-current"])
    if (branch) return branch
  } catch {
    // Detached HEAD or unreadable repo.
  }
  return null
}

const GITHUB_REMOTE_RE =
  /^(?:https?:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/

export async function detectOriginRepo(repoRoot: string): Promise<string | null> {
  try {
    const url = await runGit(repoRoot, ["remote", "get-url", "origin"])
    const match = GITHUB_REMOTE_RE.exec(url)
    return match ? match[1] : null
  } catch {
    return null
  }
}

export async function branchExists(repoRoot: string, branch: string): Promise<boolean> {
  try {
    await runGit(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`])
    return true
  } catch {
    return false
  }
}

export async function pickUniqueBranch(
  repoRoots: string[],
  baseSlug: string,
): Promise<{ branch: string; slug: string }> {
  const clean = slugify(baseSlug, "session")
  for (let i = 1; i < 1000; i++) {
    const slug = i === 1 ? clean : `${clean}-${i}`
    const branch = `gots/${slug}`
    let taken = false
    for (const root of repoRoots) {
      if (await branchExists(root, branch)) {
        taken = true
        break
      }
    }
    if (!taken) return { branch, slug }
  }
  throw new Error(`Could not find a free branch name for '${clean}'.`)
}

export async function createWorktree(
  repoRoot: string,
  targetPath: string,
  branch: string,
  baseBranch?: string | null,
): Promise<void> {
  const args = ["worktree", "add", "-b", branch, targetPath]
  if (baseBranch) {
    args.push(baseBranch)
  }
  await runGit(repoRoot, args)
}
