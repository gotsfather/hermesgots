import { randomUUID } from "node:crypto"
import { existsSync } from "node:fs"
import { realpath, stat } from "node:fs/promises"
import path from "node:path"
import type { PermissionMode } from "../agents/types.ts"
import {
  checkWorktreeClean,
  createWorktree,
  detectBaseBranch,
  detectOriginRepo,
  isGitRepo,
  pickUniqueBranch,
  removeWorktree,
  slugify,
} from "../git/git.ts"
import type { Clock } from "../model/runs.ts"
import { SCHEMA_VERSION } from "../model/types.ts"
import { ensurePrivateDir, readSchemaJson, writeJsonAtomic, WriteQueue } from "../store/fs.ts"
import { closesPath, projectsPath, workspacesPath, worktreePath } from "../store/paths.ts"

export type WorkspaceMode = "plan" | "accept_edits" | "auto"

export class ProjectError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code = "project_error") {
    super(message)
    this.name = "ProjectError"
    this.status = status
    this.code = code
  }
}

export interface ProjectFolderRecord {
  path: string
  label: string | null
  is_primary: boolean
}

export interface ProjectRecord {
  id: string
  slug: string
  name: string
  description: string | null
  created_at: number
  archived: boolean
  pinned_at: number | null
  folders: ProjectFolderRecord[]
}

interface ProjectsFile {
  schema: number
  projects: ProjectRecord[]
}

export interface WorkspaceRepoRecord {
  name: string
  repo_root: string
  path: string
  branch: string
}

export interface WorkspaceRecord {
  session_id: string
  project_id: string
  project_slug: string
  repo_root: string
  path: string
  branch: string
  mode: WorkspaceMode
  plan_pending: boolean
  plan_file: string | null
  created_at: number
  repos: WorkspaceRepoRecord[]
}

interface WorkspacesFile {
  schema: number
  workspaces: Record<string, WorkspaceRecord>
}

const VALID_MODES = new Set<WorkspaceMode>(["plan", "accept_edits", "auto"])

function normalizeMode(raw: unknown): WorkspaceMode {
  if (raw === "plan" || raw === "accept_edits" || raw === "auto") return raw
  return "auto"
}

function repoDirNames(folders: Array<{ path: string; label: string | null }>): string[] {
  const bases = folders.map((f) => path.basename(f.path))
  return folders.map((f, idx) => {
    const base = bases[idx]
    const unique = bases.filter((b) => b === base).length === 1
    return unique ? slugify(base, `repo-${idx + 1}`) : `${slugify(base, "repo")}-${idx + 1}`
  })
}

async function readProjectsFile(home: string, profile: string): Promise<ProjectsFile> {
  return (
    (await readSchemaJson<ProjectsFile>(projectsPath(home, profile), SCHEMA_VERSION)) ?? {
      schema: SCHEMA_VERSION,
      projects: [],
    }
  )
}

async function readWorkspacesFile(home: string, profile: string): Promise<WorkspacesFile> {
  return (
    (await readSchemaJson<WorkspacesFile>(workspacesPath(home, profile), SCHEMA_VERSION)) ?? {
      schema: SCHEMA_VERSION,
      workspaces: {},
    }
  )
}

const sharedQueue = new WriteQueue()

export async function addProject(
  home: string,
  profiles: string[],
  input: { paths: string[]; name?: string; description?: string },
): Promise<ProjectRecord> {
  if (!input.paths.length) {
    throw new ProjectError("Provide at least one folder path.", 400, "invalid_request")
  }
  const resolvedPaths: string[] = []
  for (const rawPath of input.paths) {
    const abs = await realpath(path.resolve(rawPath)).catch(() => {
      throw new ProjectError(`Folder not found: ${rawPath}`, 400, "invalid_path")
    })
    const info = await stat(abs)
    if (!info.isDirectory()) {
      throw new ProjectError(`Not a directory: ${rawPath}`, 400, "invalid_path")
    }
    if (!resolvedPaths.includes(abs)) resolvedPaths.push(abs)
  }

  const name = (input.name?.trim() || path.basename(resolvedPaths[0]) || "Project").slice(0, 120)
  const slugBase = slugify(name, "project")
  const nowSec = Math.floor(Date.now() / 1000)
  const id = `proj_${randomUUID().replace(/-/g, "").slice(0, 16)}`

  const primaryProfile = profiles[0] ?? "default"
  const primaryFile = await readProjectsFile(home, primaryProfile)
  let slug = slugBase
  let n = 2
  while (primaryFile.projects.some((p) => p.slug === slug)) {
    slug = `${slugBase}-${n++}`
  }

  const record: ProjectRecord = {
    id,
    slug,
    name,
    description: input.description?.trim() || null,
    created_at: nowSec,
    archived: false,
    pinned_at: null,
    folders: resolvedPaths.map((p, idx) => ({
      path: p,
      label: path.basename(p) || null,
      is_primary: idx === 0,
    })),
  }

  for (const profile of profiles) {
    const target = projectsPath(home, profile)
    await sharedQueue.run(target, async () => {
      const file = await readProjectsFile(home, profile)
      file.projects.push(record)
      await writeJsonAtomic(target, file)
    })
  }
  return record
}

export async function removeProject(
  home: string,
  profiles: string[],
  projectId: string,
): Promise<boolean> {
  let removed = false
  for (const profile of profiles) {
    const target = projectsPath(home, profile)
    await sharedQueue.run(target, async () => {
      const file = await readProjectsFile(home, profile)
      const next = file.projects.filter((p) => p.id !== projectId)
      if (next.length !== file.projects.length) {
        removed = true
        await writeJsonAtomic(target, { ...file, projects: next })
      }
    })
  }
  return removed
}

export interface TurnWorkspaceContext {
  cwd: string
  additionalDirectories: string[]
  mode: PermissionMode
}

export class ProjectStore {
  readonly home: string
  #clock: Clock
  #queue = sharedQueue

  constructor(home: string, clock: Clock) {
    this.home = home
    this.#clock = clock
  }

  async #findProject(profile: string, projectId: string): Promise<ProjectRecord | undefined> {
    const file = await readProjectsFile(this.home, profile)
    return file.projects.find((p) => p.id === projectId)
  }

  async listProjects(profile: string) {
    const file = await readProjectsFile(this.home, profile)
    const projects = await Promise.all(
      file.projects.map(async (project) => {
        const folders = await Promise.all(
          project.folders.map(async (folder) => {
            const exists = existsSync(folder.path)
            const git = exists && isGitRepo(folder.path)
            const repo = git ? await detectOriginRepo(folder.path) : null
            const branch = git ? await detectBaseBranch(folder.path) : null
            return {
              path: folder.path,
              label: folder.label,
              is_primary: folder.is_primary,
              git,
              repo,
              branch,
            }
          }),
        )
        return {
          id: project.id,
          slug: project.slug,
          name: project.name,
          description: project.description,
          created_at: project.created_at,
          last_active: null,
          status: "ready",
          archived: project.archived,
          pinned_at: project.pinned_at,
          folders,
        }
      }),
    )
    return { object: "gots.projects", projects }
  }

  async updateProject(
    profile: string,
    projectId: string,
    patch: { name?: unknown; description?: unknown; archived?: unknown; pinned?: unknown },
  ): Promise<ProjectRecord> {
    const target = projectsPath(this.home, profile)
    return this.#queue.run(target, async () => {
      const file = await readProjectsFile(this.home, profile)
      const project = file.projects.find((p) => p.id === projectId)
      if (!project) {
        throw new ProjectError("Project not found.", 404, "not_found")
      }
      if (patch.name !== undefined) {
        if (typeof patch.name !== "string" || !patch.name.trim()) {
          throw new ProjectError("Name the project.", 400, "invalid_request")
        }
        project.name = patch.name.trim().slice(0, 120)
      }
      if (patch.description !== undefined) {
        if (patch.description !== null && typeof patch.description !== "string") {
          throw new ProjectError("description must be a string.", 400, "invalid_request")
        }
        project.description =
          typeof patch.description === "string" && patch.description.trim()
            ? patch.description.trim()
            : null
      }
      if (patch.archived !== undefined) {
        if (typeof patch.archived !== "boolean") {
          throw new ProjectError("archived must be true or false.", 400, "invalid_request")
        }
        project.archived = patch.archived
      }
      if (patch.pinned !== undefined) {
        if (typeof patch.pinned !== "boolean") {
          throw new ProjectError("pinned must be true or false.", 400, "invalid_request")
        }
        project.pinned_at = patch.pinned
          ? (project.pinned_at ?? Math.floor(this.#clock.now() / 1000))
          : null
      }
      await writeJsonAtomic(target, file)
      return project
    })
  }

  #instructionsFor(record: WorkspaceRecord): string {
    const list = record.repos.map((r) => `${r.name} (${r.path})`).join(", ")
    return `Work in branch ${record.branch}. Repositories: ${list}.`
  }

  async #blockedReason(profile: string, record: WorkspaceRecord | null): Promise<string | null> {
    if (!record) return null
    const project = await this.#findProject(profile, record.project_id)
    if (!project) return "This project was removed."
    if (project.archived) return "This project is archived."
    for (const repo of record.repos) {
      if (!existsSync(repo.repo_root)) {
        return `Repository folder is missing: ${repo.repo_root}`
      }
      if (!existsSync(repo.path)) {
        return `Worktree folder is missing: ${repo.path}`
      }
    }
    return null
  }

  async getWorkspace(profile: string, sessionId: string) {
    const file = await readWorkspacesFile(this.home, profile)
    const record = file.workspaces[sessionId] ?? null
    return {
      object: "gots.workspace",
      workspace: record,
      instructions: record ? this.#instructionsFor(record) : null,
      blocked: await this.#blockedReason(profile, record),
    }
  }

  async ensureWorkspace(
    profile: string,
    sessionId: string,
    input: { projectId?: unknown; task?: unknown; mode?: unknown; repos?: unknown },
  ) {
    const wsFilePath = workspacesPath(this.home, profile)
    const existingFile = await readWorkspacesFile(this.home, profile)
    const existing = existingFile.workspaces[sessionId]
    if (existing) {
      const blocked = await this.#blockedReason(profile, existing)
      if (blocked) {
        throw new ProjectError(blocked, 409, "workspace_blocked")
      }
      if (input.mode !== undefined && VALID_MODES.has(input.mode as WorkspaceMode)) {
        existing.mode = input.mode as WorkspaceMode
        await this.#queue.run(wsFilePath, async () => {
          const fresh = await readWorkspacesFile(this.home, profile)
          if (fresh.workspaces[sessionId]) {
            fresh.workspaces[sessionId].mode = existing.mode
            await writeJsonAtomic(wsFilePath, fresh)
          }
        })
      }
      return {
        object: "gots.workspace",
        workspace: existing,
        instructions: this.#instructionsFor(existing),
        blocked: null,
      }
    }

    if (typeof input.projectId !== "string" || !input.projectId.trim()) {
      throw new ProjectError("project_id is required.", 400, "invalid_request")
    }
    const project = await this.#findProject(profile, input.projectId.trim())
    if (!project) {
      throw new ProjectError("This project was removed or does not exist.", 409, "project_missing")
    }
    if (project.archived) {
      throw new ProjectError("This project is archived.", 409, "project_archived")
    }

    let selectedFolders = project.folders
    if (input.repos !== undefined) {
      if (!Array.isArray(input.repos) || !input.repos.every((r) => typeof r === "string")) {
        throw new ProjectError("repos must be a list of folder paths.", 400, "invalid_request")
      }
      const wanted = new Set(input.repos)
      selectedFolders = project.folders.filter((f) => wanted.has(f.path))
      if (selectedFolders.length === 0) {
        throw new ProjectError(
          "None of the requested repositories belong to this project.",
          409,
          "repos_missing",
        )
      }
    }

    for (const folder of selectedFolders) {
      if (!existsSync(folder.path)) {
        throw new ProjectError(`Project folder is missing: ${folder.path}`, 409, "folder_missing")
      }
      if (!isGitRepo(folder.path)) {
        throw new ProjectError(
          `Project folder is not a git repository: ${folder.path}`,
          409,
          "not_git_repo",
        )
      }
    }

    const baseSlug = slugify(
      typeof input.task === "string" && input.task.trim() ? input.task : sessionId,
      slugify(sessionId, "session"),
    )
    const { branch, slug: sessionSlug } = await pickUniqueBranch(
      selectedFolders.map((f) => f.path),
      baseSlug,
    )
    const dirNames = repoDirNames(selectedFolders)
    const repoRecords: WorkspaceRepoRecord[] = []

    for (let i = 0; i < selectedFolders.length; i++) {
      const folder = selectedFolders[i]
      const target = worktreePath(this.home, project.slug, sessionSlug, dirNames[i])
      await ensurePrivateDir(path.dirname(target))
      const baseBranch = await detectBaseBranch(folder.path)
      await createWorktree(folder.path, target, branch, baseBranch)
      const originRepo = await detectOriginRepo(folder.path)
      repoRecords.push({
        name: originRepo ?? (folder.label || path.basename(folder.path)),
        repo_root: folder.path,
        path: target,
        branch,
      })
    }

    const record: WorkspaceRecord = {
      session_id: sessionId,
      project_id: project.id,
      project_slug: project.slug,
      repo_root: repoRecords[0].repo_root,
      path: repoRecords[0].path,
      branch,
      mode: normalizeMode(input.mode),
      plan_pending: false,
      plan_file: null,
      created_at: Math.floor(this.#clock.now() / 1000),
      repos: repoRecords,
    }

    await this.#queue.run(wsFilePath, async () => {
      const file = await readWorkspacesFile(this.home, profile)
      file.workspaces[sessionId] = record
      await writeJsonAtomic(wsFilePath, file)
    })

    return {
      object: "gots.workspace",
      workspace: record,
      instructions: this.#instructionsFor(record),
      blocked: null,
    }
  }

  async resolveTurnWorkspace(
    profile: string,
    sessionId: string,
  ): Promise<TurnWorkspaceContext | null> {
    const file = await readWorkspacesFile(this.home, profile)
    const record = file.workspaces[sessionId]
    if (!record) return null
    const blocked = await this.#blockedReason(profile, record)
    if (blocked) {
      throw new ProjectError(blocked, 409, "workspace_unavailable")
    }
    return {
      cwd: record.path,
      additionalDirectories: record.repos.slice(1).map((r) => r.path),
      mode: record.mode,
    }
  }

  async setMode(profile: string, sessionId: string, rawMode: unknown) {
    if (typeof rawMode !== "string" || !VALID_MODES.has(rawMode as WorkspaceMode)) {
      throw new ProjectError("Mode must be plan, accept_edits, or auto.", 400, "invalid_request")
    }
    const wsFilePath = workspacesPath(this.home, profile)
    const updated = await this.#queue.run(wsFilePath, async () => {
      const file = await readWorkspacesFile(this.home, profile)
      const record = file.workspaces[sessionId]
      if (!record) return null
      record.mode = rawMode as WorkspaceMode
      record.plan_pending = false
      await writeJsonAtomic(wsFilePath, file)
      return record
    })
    if (!updated) return null
    return {
      object: "gots.workspace",
      workspace: updated,
      instructions: this.#instructionsFor(updated),
      blocked: await this.#blockedReason(profile, updated),
    }
  }

  #runningCloses = new Map<string, Promise<void>>()

  async #readClosesFile(profile: string): Promise<ClosesFile> {
    return (
      (await readSchemaJson<ClosesFile>(closesPath(this.home, profile), SCHEMA_VERSION)) ?? {
        schema: SCHEMA_VERSION,
        closes: {},
      }
    )
  }

  async #writeCloseRecord(profile: string, row: CloseRecord): Promise<void> {
    const target = closesPath(this.home, profile)
    await this.#queue.run(target, async () => {
      const file = await this.#readClosesFile(profile)
      file.closes[row.session_id] = row
      const entries = Object.values(file.closes)
      if (entries.length > 200) {
        const keep = entries
          .sort((a, b) => (b.ended_at ?? b.started_at) - (a.ended_at ?? a.started_at))
          .slice(0, 200)
        file.closes = Object.fromEntries(keep.map((entry) => [entry.session_id, entry]))
      }
      await writeJsonAtomic(target, file)
    })
  }

  #spawnClose(profile: string, sessionId: string, repos: WorkspaceRepoRecord[]): void {
    const key = `${profile}\0${sessionId}`
    if (this.#runningCloses.has(key)) return
    const task = this.#runClose(profile, sessionId, repos).finally(() => {
      this.#runningCloses.delete(key)
    })
    this.#runningCloses.set(key, task)
  }

  async #runClose(profile: string, sessionId: string, repos: WorkspaceRepoRecord[]): Promise<void> {
    const kept: CloseKeptItem[] = []
    const results: CloseResultItem[] = []
    let error: string | null = null

    try {
      for (const repo of repos) {
        if (!existsSync(repo.path)) {
          results.push({ name: repo.name, removed: true })
          continue
        }
        const baseBranch = existsSync(repo.repo_root)
          ? await detectBaseBranch(repo.repo_root)
          : null
        let check: { clean: boolean; reason?: string }
        try {
          check = await checkWorktreeClean(repo.path, baseBranch)
        } catch (err) {
          check = {
            clean: false,
            reason: err instanceof Error ? err.message : "Could not inspect worktree state.",
          }
        }
        if (!check.clean) {
          const reason = check.reason ?? "Worktree has uncommitted or unpushed work."
          kept.push({ name: repo.name, path: repo.path, reason })
          results.push({ name: repo.name, removed: false, reason })
          continue
        }
        try {
          await removeWorktree(repo.repo_root, repo.path)
          results.push({ name: repo.name, removed: true })
        } catch (err) {
          const reason = err instanceof Error ? err.message : "Could not remove worktree."
          kept.push({ name: repo.name, path: repo.path, reason })
          results.push({ name: repo.name, removed: false, reason })
        }
      }

      if (kept.length === 0) {
        const wsFilePath = workspacesPath(this.home, profile)
        await this.#queue.run(wsFilePath, async () => {
          const file = await readWorkspacesFile(this.home, profile)
          if (file.workspaces[sessionId]) {
            delete file.workspaces[sessionId]
            await writeJsonAtomic(wsFilePath, file)
          }
        })
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err)
    }

    const existing = (await this.#readClosesFile(profile)).closes[sessionId]
    const finished: CloseRecord = {
      session_id: sessionId,
      project_id: existing?.project_id ?? null,
      state: "done",
      started_at: existing?.started_at ?? this.#clock.now(),
      ended_at: this.#clock.now(),
      repos: existing?.repos ?? repos,
      removed: kept.length === 0 && error === null,
      kept,
      results,
      error,
    }
    await this.#writeCloseRecord(profile, finished)
  }

  async startClose(profile: string, sessionId: string) {
    const file = await this.#readClosesFile(profile)
    const existing = file.closes[sessionId]
    const wsFile = await readWorkspacesFile(this.home, profile)
    const workspace = wsFile.workspaces[sessionId]

    if (existing && existing.state === "closing") {
      this.#spawnClose(profile, sessionId, workspace?.repos ?? existing.repos)
      return publicClose(existing)
    }

    const now = this.#clock.now()
    if (!workspace) {
      const doneRow: CloseRecord = {
        session_id: sessionId,
        project_id: existing?.project_id ?? null,
        state: "done",
        started_at: now,
        ended_at: now,
        repos: existing?.repos ?? [],
        removed: true,
        kept: [],
        results: [],
        error: null,
      }
      await this.#writeCloseRecord(profile, doneRow)
      return publicClose(doneRow)
    }

    const closingRow: CloseRecord = {
      session_id: sessionId,
      project_id: workspace.project_id,
      state: "closing",
      started_at: now,
      ended_at: null,
      repos: [...workspace.repos],
      removed: false,
      kept: [],
      results: [],
      error: null,
    }
    await this.#writeCloseRecord(profile, closingRow)
    this.#spawnClose(profile, sessionId, closingRow.repos)
    return publicClose(closingRow)
  }

  async readClose(profile: string, sessionId: string) {
    const file = await this.#readClosesFile(profile)
    const row = file.closes[sessionId]
    if (!row) {
      return { object: "gots.closing", session_id: sessionId, state: "none" }
    }
    return publicClose(row)
  }

  async readCloses(profile: string, limit = 20) {
    const file = await this.#readClosesFile(profile)
    const rows = Object.values(file.closes)
      .filter((row) => row.state === "done")
      .sort((a, b) => (b.ended_at ?? 0) - (a.ended_at ?? 0))
      .slice(0, limit)
    return { object: "gots.closes", closes: rows.map(publicClose) }
  }

  async resumeCloses(profiles: string[]): Promise<void> {
    for (const profile of profiles) {
      const file = await this.#readClosesFile(profile)
      const wsFile = await readWorkspacesFile(this.home, profile)
      for (const row of Object.values(file.closes)) {
        if (row.state === "closing") {
          const repos = wsFile.workspaces[row.session_id]?.repos ?? row.repos
          this.#spawnClose(profile, row.session_id, repos)
        }
      }
    }
  }

  async waitForCloses(): Promise<void> {
    while (this.#runningCloses.size > 0) {
      await Promise.allSettled([...this.#runningCloses.values()])
    }
  }
}

export interface CloseKeptItem {
  name: string
  path: string
  reason: string
}

export interface CloseResultItem {
  name: string
  removed: boolean
  reason?: string
}

export interface CloseRecord {
  session_id: string
  project_id: string | null
  state: "closing" | "done" | "failed"
  started_at: number
  ended_at: number | null
  repos: WorkspaceRepoRecord[]
  removed: boolean
  kept: CloseKeptItem[]
  results: CloseResultItem[]
  error: string | null
}

interface ClosesFile {
  schema: number
  closes: Record<string, CloseRecord>
}

function publicClose(row: CloseRecord) {
  return {
    object: "gots.closing",
    session_id: row.session_id,
    state: row.state,
    started_at: row.started_at,
    ended_at: row.ended_at,
    repos: row.repos.map((r) => r.name),
    removed: row.removed,
    kept: row.kept,
    results: row.results,
    error: row.error,
  }
}
