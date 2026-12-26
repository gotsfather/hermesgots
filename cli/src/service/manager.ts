import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

export type ServiceAction = "install" | "uninstall" | "start" | "stop" | "status"

export type ServiceExec = (
  command: string,
  args: string[],
) => Promise<{ stdout: string; stderr: string }>

export interface ServiceOptions {
  platform?: NodeJS.Platform
  userHome?: string
  home: string
  port: number
  nodePath?: string
  entryPath: string
  user?: string
  exec?: ServiceExec
}

export interface ServiceResult {
  ok: boolean
  message: string
}

export const SYSTEMD_UNIT_NAME = "gots.service"
export const LAUNCHD_LABEL = "dev.hermesgots.cli"

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function systemdQuote(value: string): string {
  if (/[\s"\\]/.test(value)) {
    return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
  }
  return value
}

export function renderSystemdUnit(params: {
  nodePath: string
  entryPath: string
  port: number
  home: string
}): string {
  return `[Unit]
Description=Gots CLI local agent host
After=network.target

[Service]
Type=simple
ExecStart=${systemdQuote(params.nodePath)} ${systemdQuote(params.entryPath)} serve --port ${params.port}
Environment=GOTS_HOME=${systemdQuote(params.home)}
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
`
}

export function renderLaunchdPlist(params: {
  nodePath: string
  entryPath: string
  port: number
  home: string
  logDir: string
}): string {
  const stdoutLog = path.join(params.logDir, "service.out.log")
  const stderrLog = path.join(params.logDir, "service.err.log")
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCHD_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xmlEscape(params.nodePath)}</string>
    <string>${xmlEscape(params.entryPath)}</string>
    <string>serve</string>
    <string>--port</string>
    <string>${params.port}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>GOTS_HOME</key>
    <string>${xmlEscape(params.home)}</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${xmlEscape(stdoutLog)}</string>
  <key>StandardErrorPath</key>
  <string>${xmlEscape(stderrLog)}</string>
</dict>
</plist>
`
}

async function defaultExec(command: string, args: string[]) {
  const { stdout, stderr } = await execFileAsync(command, args, { timeout: 15_000 })
  return { stdout: String(stdout ?? ""), stderr: String(stderr ?? "") }
}

function currentUsername(): string {
  try {
    return os.userInfo().username
  } catch {
    return "$USER"
  }
}

function npxCacheNote(entryPath: string): string | null {
  if (!entryPath.includes(`${path.sep}_npx${path.sep}`)) return null
  return (
    "Warning: this service points inside npm's _npx cache, which can be cleared. " +
    "For a permanent binary path, run: npm install -g https://github.com/gotsfather/hermesgots (or @hermesgots/cli)"
  )
}

export async function runServiceCommand(
  action: ServiceAction,
  options: ServiceOptions,
): Promise<ServiceResult> {
  const platform = options.platform ?? process.platform
  const userHome = options.userHome ?? os.homedir()
  const nodePath = options.nodePath ?? process.execPath
  const exec = options.exec ?? defaultExec
  const npxNote = npxCacheNote(options.entryPath)

  if (platform === "linux") {
    const unitDir = path.join(userHome, ".config", "systemd", "user")
    const unitPath = path.join(unitDir, SYSTEMD_UNIT_NAME)
    const user = options.user ?? currentUsername()

    if (action === "install") {
      await mkdir(unitDir, { recursive: true })
      const content = renderSystemdUnit({
        nodePath,
        entryPath: options.entryPath,
        port: options.port,
        home: options.home,
      })
      await writeFile(unitPath, content, { mode: 0o644 })
      await exec("systemctl", ["--user", "daemon-reload"])
      await exec("systemctl", ["--user", "enable", "--now", SYSTEMD_UNIT_NAME])
      // Never enable lingering silently; explain how the user can opt in.
      const lines = [
        `Installed and started ${unitPath}.`,
        `Note: systemd user services stop on logout unless lingering is enabled.`,
        `To keep Gots running when logged out, run: sudo loginctl enable-linger ${user}`,
      ]
      if (npxNote) lines.push(npxNote)
      return {
        ok: true,
        message: lines.join("\n"),
      }
    }
    if (action === "uninstall") {
      try {
        await exec("systemctl", ["--user", "disable", "--now", SYSTEMD_UNIT_NAME])
      } catch {
        // Unit may already be stopped or disabled.
      }
      if (existsSync(unitPath)) {
        await unlink(unitPath)
      }
      await exec("systemctl", ["--user", "daemon-reload"])
      return { ok: true, message: `Removed ${unitPath}.` }
    }
    if (action === "start") {
      await exec("systemctl", ["--user", "start", SYSTEMD_UNIT_NAME])
      return { ok: true, message: `Started ${SYSTEMD_UNIT_NAME}.` }
    }
    if (action === "stop") {
      await exec("systemctl", ["--user", "stop", SYSTEMD_UNIT_NAME])
      return { ok: true, message: `Stopped ${SYSTEMD_UNIT_NAME}.` }
    }
    const status = await exec("systemctl", ["--user", "status", "--no-pager", SYSTEMD_UNIT_NAME])
    return { ok: true, message: (status.stdout || status.stderr).trim() || "active" }
  }

  if (platform === "darwin") {
    const agentsDir = path.join(userHome, "Library", "LaunchAgents")
    const plistPath = path.join(agentsDir, `${LAUNCHD_LABEL}.plist`)
    const logDir = path.join(options.home, "logs")

    if (action === "install") {
      await mkdir(agentsDir, { recursive: true })
      await mkdir(logDir, { recursive: true, mode: 0o700 })
      const content = renderLaunchdPlist({
        nodePath,
        entryPath: options.entryPath,
        port: options.port,
        home: options.home,
        logDir,
      })
      await writeFile(plistPath, content, { mode: 0o644 })
      await exec("launchctl", ["load", "-w", plistPath])
      const lines = [`Installed and loaded ${plistPath}.`]
      if (npxNote) lines.push(npxNote)
      return { ok: true, message: lines.join("\n") }
    }
    if (action === "uninstall") {
      try {
        await exec("launchctl", ["unload", "-w", plistPath])
      } catch {
        // Agent may not be loaded.
      }
      if (existsSync(plistPath)) {
        await unlink(plistPath)
      }
      return { ok: true, message: `Removed ${plistPath}.` }
    }
    if (action === "start") {
      await exec("launchctl", ["start", LAUNCHD_LABEL])
      return { ok: true, message: `Started ${LAUNCHD_LABEL}.` }
    }
    if (action === "stop") {
      await exec("launchctl", ["stop", LAUNCHD_LABEL])
      return { ok: true, message: `Stopped ${LAUNCHD_LABEL}.` }
    }
    const status = await exec("launchctl", ["list", LAUNCHD_LABEL])
    return { ok: true, message: (status.stdout || status.stderr).trim() || "loaded" }
  }

  return {
    ok: false,
    message: `Service management is supported on Linux (systemd) and macOS (launchd), not '${platform}'.`,
  }
}
