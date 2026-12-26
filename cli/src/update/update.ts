import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { CLI_VERSION } from "../model/types.ts"
import { LAUNCHD_LABEL, SYSTEMD_UNIT_NAME } from "../service/manager.ts"

export const PACKAGE_NAME = "@hermesgots/cli"
export const GITHUB_SOURCE = "github:gotsfather/hermesgots"

export type UpdateExec = (
  command: string,
  args: string[],
) => Promise<{ stdout: string; stderr: string }>

export interface UpdateOptions {
  /** The running CLI's own entry file, to tell an npm install from a checkout. */
  entryPath: string
  /** Where to update from; by default npm once the package is published there, else GitHub. */
  from?: "npm" | "github"
  /** A branch, tag or commit on GitHub, for `from: "github"`. */
  ref?: string
  /** Install even when npm's latest is the version already running. */
  force?: boolean
  platform?: NodeJS.Platform
  userHome?: string
  uid?: number
  exec?: UpdateExec
  /** Prints a step as it starts. */
  log?: (line: string) => void
}

export interface UpdateResult {
  ok: boolean
  message: string
}

const execFileAsync = promisify(execFile)
const defaultExec: UpdateExec = async (command, args) => {
  const { stdout, stderr } = await execFileAsync(command, args, {
    timeout: 10 * 60_000,
    maxBuffer: 16 * 1024 * 1024,
  })
  return { stdout, stderr }
}

function failureText(err: unknown): string {
  const stderr = (err as { stderr?: unknown })?.stderr
  const line =
    typeof stderr === "string"
      ? stderr
          .split("\n")
          .map((l) => l.replace(/^npm (error|ERR!)\s*/, "").trim())
          .find((l) => l.length > 0 && !/^code\s/.test(l))
      : undefined
  return line || (err instanceof Error ? err.message : String(err))
}

/** How this copy of gots was installed, judged from where its entry file lives. */
export function installKind(entryPath: string): "npx" | "global" | "checkout" {
  const parts = path.resolve(entryPath).split(path.sep)
  if (parts.includes("_npx")) return "npx"
  if (parts.includes("node_modules")) return "global"
  return "checkout"
}

async function publishedVersion(exec: UpdateExec): Promise<string | null> {
  try {
    const { stdout } = await exec("npm", ["view", PACKAGE_NAME, "version"])
    const version = stdout.trim()
    return version || null
  } catch {
    // Not published yet (E404), or the registry can't be reached.
    return null
  }
}

/** The global install's version and the folder it lives in, as npm reports them. */
async function globalInstall(
  exec: UpdateExec,
): Promise<{ version: string | null; dir: string | null }> {
  try {
    const root = (await exec("npm", ["root", "-g"])).stdout.trim()
    const dir = path.join(root, PACKAGE_NAME)
    const raw = await readFile(path.join(dir, "package.json"), "utf8")
    const version = (JSON.parse(raw) as { version?: unknown }).version
    return { version: typeof version === "string" ? version : null, dir }
  } catch {
    return { version: null, dir: null }
  }
}

/** Restarts an installed background service so it runs the new copy; says what it did. */
async function restartService(
  exec: UpdateExec,
  platform: NodeJS.Platform,
  userHome: string,
  uid: number | undefined,
  installDir: string | null,
): Promise<string | null> {
  const definition =
    platform === "linux"
      ? path.join(userHome, ".config", "systemd", "user", SYSTEMD_UNIT_NAME)
      : platform === "darwin"
        ? path.join(userHome, "Library", "LaunchAgents", `${LAUNCHD_LABEL}.plist`)
        : null
  if (!definition || !existsSync(definition)) return null
  // A service installed from npx's cache or a checkout would restart on its old copy.
  if (installDir && !(await readFile(definition, "utf8")).includes(installDir)) {
    return "The background service runs another copy of gots; run 'gots service install' to move it onto this one."
  }
  if (platform === "linux") {
    await exec("systemctl", ["--user", "restart", SYSTEMD_UNIT_NAME])
    return `Restarted ${SYSTEMD_UNIT_NAME}.`
  }
  if (platform === "darwin") {
    if (uid === undefined) return null
    try {
      await exec("launchctl", ["kickstart", "-k", `gui/${uid}/${LAUNCHD_LABEL}`])
      return `Restarted ${LAUNCHD_LABEL}.`
    } catch {
      // Not loaded, as after `gots service stop`: leave it stopped.
      return `${LAUNCHD_LABEL} is stopped; it runs the new version once you start it.`
    }
  }
  return null
}

/**
 * Installs the latest gots globally: from npm once `@hermesgots/cli` is published there, until
 * then from GitHub, by packing the repository and installing the package file, since a git URL
 * can't be installed with `-g` directly. Then restarts the background service if one is installed.
 */
export async function runUpdate(options: UpdateOptions): Promise<UpdateResult> {
  const exec = options.exec ?? defaultExec
  const log = options.log ?? (() => {})
  const platform = options.platform ?? process.platform
  const userHome = options.userHome ?? os.homedir()
  const uid = "uid" in options ? options.uid : process.getuid?.()

  const kind = installKind(options.entryPath)
  if (kind === "checkout") {
    const root = path.resolve(path.dirname(options.entryPath), "..", "..")
    return {
      ok: false,
      message:
        `This gots runs from a checkout at ${root}, so updating it is a git pull there:\n` +
        "  git pull && cd cli && pnpm install && pnpm build",
    }
  }

  let from = options.from
  let latest: string | null = null
  if (from !== "github") {
    latest = await publishedVersion(exec)
    if (!latest && from === "npm") {
      return { ok: false, message: `${PACKAGE_NAME} isn't on npm yet; try --from github.` }
    }
    from = latest ? "npm" : "github"
  }
  if (from === "npm" && options.ref) {
    return { ok: false, message: "--ref picks a GitHub branch or tag; use it with --from github." }
  }

  if (from === "npm" && latest === CLI_VERSION && kind === "global" && !options.force) {
    return { ok: true, message: `gots ${CLI_VERSION} is the latest version.` }
  }

  const source = `${GITHUB_SOURCE}${options.ref ? `#${options.ref}` : ""}`
  if (from === "npm") {
    log(`Installing ${PACKAGE_NAME}@${latest} from npm…`)
    try {
      await exec("npm", ["install", "-g", `${PACKAGE_NAME}@${latest}`])
    } catch (err) {
      return { ok: false, message: `npm couldn't install it: ${failureText(err)}` }
    }
  } else {
    const dir = await mkdtemp(path.join(os.tmpdir(), "gots-update-"))
    try {
      log(`Building gots from ${source}…`)
      let file: string
      try {
        const { stdout } = await exec("npm", ["pack", source, "--pack-destination", dir, "--json"])
        const packed = JSON.parse(stdout) as Array<{ filename?: unknown }>
        const name = packed.at(-1)?.filename
        if (typeof name !== "string" || !name) throw new Error("npm pack named no file.")
        file = path.join(dir, path.basename(name))
      } catch (err) {
        return { ok: false, message: `Couldn't build gots from GitHub: ${failureText(err)}` }
      }
      log("Installing it…")
      try {
        await exec("npm", ["install", "-g", file])
      } catch (err) {
        return { ok: false, message: `npm couldn't install it: ${failureText(err)}` }
      }
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }

  const installed = await globalInstall(exec)
  const version = installed.version ?? latest ?? "the latest version"
  const lines = [
    `Updated gots to ${version} from ${from === "npm" ? "npm" : source.replace("github:", "GitHub ")}.`,
  ]
  if (kind === "npx") {
    lines.push("You ran this through npx; the `gots` command now runs the installed copy.")
  }
  try {
    const restarted = await restartService(exec, platform, userHome, uid, installed.dir)
    if (restarted) lines.push(restarted)
  } catch (err) {
    lines.push(`Couldn't restart the service (${failureText(err)}); run 'gots service start'.`)
  }
  return { ok: true, message: lines.join("\n") }
}
