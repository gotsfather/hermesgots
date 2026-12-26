#!/usr/bin/env node
import readline from "node:readline/promises"
import { fileURLToPath } from "node:url"
import { ClaudeAgent } from "./agents/claude.ts"
import { FakeAgent } from "./agents/fake.ts"
import type { Agent } from "./agents/types.ts"
import { startServer } from "./api/serve.ts"
import { formatDoctor, runDoctor } from "./diagnostics/doctor.ts"
import { followAccess, formatAccessEntry, readRecentAccess } from "./diagnostics/logs.ts"
import { collectStatus, formatStatus } from "./diagnostics/status.ts"
import { detectInstalledAgents } from "./link/agents.ts"
import { resolveLinkUrl, rotateKeys, runLink } from "./link/link.ts"
import { SYSTEM_CLOCK } from "./model/runs.ts"
import type { AgentKind } from "./model/types.ts"
import { addProject, ProjectStore, removeProject } from "./projects/store.ts"
import { runServiceCommand, type ServiceAction } from "./service/manager.ts"
import { runUpdate } from "./update/update.ts"
import { versionReport } from "./version/version.ts"
import { HostStore } from "./store/host-store.ts"
import { accessLogPath, defaultGotsHome } from "./store/paths.ts"

const HELP = `Usage: gots <command> [options]

Commands:
  link [--url URL] [--origin URL]... [--default claude|codex] [--yes]
      Find installed agents, generate keys, save host config, and print a link + QR code.
  serve [--port 8765]
      Run the loopback HTTP service in the foreground.
  service <install|uninstall|start|stop|status> [--port 8765]
      Manage the user background service (systemd on Linux, launchd on macOS).
  project add <path> [more-paths...] [--name NAME] [--description DESC]
      Register a local folder or multi-repo project.
  project list
      List registered local projects.
  project remove <id>
      Unregister a project without deleting files on disk.
  status [--port 8765]
      Show host URL, service health, agents, live runs, and next routine.
  doctor [--port 8765]
      Check Node, agent versions, sign-in, git, permissions, health, and HTTPS.
  logs [--lines 50] [--no-follow]
      Show the service's recent requests (method, status, time, path), then follow new ones.
  key rotate
      Replace all profile API keys. Linked devices must link again.
  update [--from npm|github] [--ref REF] [--force]
      Install the latest gots (from GitHub until it is on npm) and restart the service.

Options:
  --version, -v
      Print the version and its commit, when it was built, and where it was installed from.
`

function flagValues(args: string[], flag: string): string[] {
  const values: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && args[i + 1] !== undefined) {
      values.push(args[i + 1])
      i++
    }
  }
  return values
}

function firstFlag(args: string[], flag: string): string | undefined {
  return flagValues(args, flag)[0]
}

async function cmdLogs(args: string[]): Promise<number> {
  const linesRaw = firstFlag(args, "--lines") ?? "50"
  const lines = Number(linesRaw)
  if (!Number.isInteger(lines) || lines < 0) {
    process.stderr.write(`Error: invalid --lines ${linesRaw}\n`)
    return 2
  }
  const file = accessLogPath(defaultGotsHome())
  const recent = await readRecentAccess(file, lines)
  for (const entry of recent) process.stdout.write(`${formatAccessEntry(entry)}\n`)
  if (args.includes("--no-follow")) {
    if (recent.length === 0) process.stderr.write("No requests logged yet.\n")
    return 0
  }
  process.stderr.write("Following new requests. Press Ctrl+C to stop.\n")
  const stop = new AbortController()
  process.once("SIGINT", () => stop.abort())
  process.once("SIGTERM", () => stop.abort())
  await followAccess(
    file,
    (entry) => {
      process.stdout.write(`${formatAccessEntry(entry)}\n`)
    },
    { signal: stop.signal },
  )
  return 0
}

async function promptLine(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(question)).trim()
  } finally {
    rl.close()
  }
}

async function cmdLink(args: string[]): Promise<number> {
  const home = defaultGotsHome()
  const assumeYes = args.includes("--yes") || args.includes("-y")
  const defaultRaw = firstFlag(args, "--default")
  if (defaultRaw && defaultRaw !== "claude" && defaultRaw !== "codex") {
    process.stderr.write("Error: --default must be 'claude' or 'codex'.\n")
    return 2
  }

  let url: string
  try {
    url = await resolveLinkUrl({
      explicitUrl: firstFlag(args, "--url"),
      assumeYes,
      isTTY: Boolean(process.stdin.isTTY),
      prompt: promptLine,
    })
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`)
    return 2
  }

  const result = await runLink({
    home,
    url,
    origins: flagValues(args, "--origin"),
    defaultAgent: defaultRaw as AgentKind | undefined,
  })

  process.stdout.write(`Host URL: ${result.config.url}\n`)
  process.stdout.write(
    `Profiles: ${result.profiles.map((p) => `${p.name} (${p.agent})`).join(", ")}\n`,
  )
  process.stdout.write(`\nOpen this link in Gots:\n${result.deepLink}\n\n`)
  process.stdout.write(`${result.qr}\n`)
  process.stdout.write(`${result.warning}\n`)
  if (result.httpNotice) {
    process.stdout.write(`Note: ${result.httpNotice}\n`)
  }
  return 0
}

async function cmdServe(args: string[]): Promise<number> {
  const home = defaultGotsHome()
  const portRaw = firstFlag(args, "--port") ?? "8765"
  const port = Number(portRaw)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    process.stderr.write(`Error: invalid port ${portRaw}\n`)
    return 2
  }
  const store = await HostStore.open(home)
  const agents: Partial<Record<"claude" | "codex", Agent>> = {}
  if (process.env.GOTS_FAKE_AGENTS === "1") {
    const fake = new FakeAgent()
    agents.claude = fake
    agents.codex = fake
  } else {
    const detected = await detectInstalledAgents()
    const detectedClaude = detected.find((a) => a.kind === "claude")
    agents.claude = new ClaudeAgent({
      executablePath: detectedClaude?.path ?? "claude",
    })
  }
  const server = await startServer({ store, port, agents })
  process.stdout.write(`gots listening on http://${server.hostname}:${server.port}\n`)

  await new Promise<void>((resolve) => {
    const shutdown = () => {
      void server.close().finally(() => resolve())
    }
    process.once("SIGTERM", shutdown)
    process.once("SIGINT", shutdown)
  })
  return 0
}

function positionalArgs(args: string[], flagsWithValue: Set<string>): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (flagsWithValue.has(arg)) {
      i++
      continue
    }
    if (arg.startsWith("-")) continue
    out.push(arg)
  }
  return out
}

async function cmdProject(args: string[]): Promise<number> {
  const [sub, ...rest] = args
  const home = defaultGotsHome()
  const store = await HostStore.open(home)
  const config = await store.readConfig()
  const profiles =
    config && config.profiles.length > 0 ? config.profiles.map((p) => p.name) : ["default"]

  if (sub === "add") {
    const paths = positionalArgs(rest, new Set(["--name", "--description"]))
    if (paths.length === 0) {
      process.stderr.write(
        "Usage: gots project add <path> [more-paths...] [--name NAME] [--description DESC]\n",
      )
      return 2
    }
    const created = await addProject(home, {
      paths,
      name: firstFlag(rest, "--name"),
      description: firstFlag(rest, "--description"),
    })
    process.stdout.write(`Added project ${created.name} (${created.id})\n`)
    for (const folder of created.folders) {
      process.stdout.write(`  ${folder.path}\n`)
    }
    return 0
  }

  if (sub === "list") {
    const ps = new ProjectStore(home, SYSTEM_CLOCK)
    const { projects } = await ps.listProjects(profiles[0])
    if (projects.length === 0) {
      process.stdout.write("No projects registered.\n")
      return 0
    }
    for (const p of projects) {
      const tag = p.archived ? " [archived]" : ""
      process.stdout.write(`${p.id}  ${p.name}${tag}\n`)
      for (const f of p.folders) {
        process.stdout.write(`  ${f.path}${f.repo ? ` (${f.repo})` : ""}\n`)
      }
    }
    return 0
  }

  if (sub === "remove") {
    const id = rest[0]
    if (!id) {
      process.stderr.write("Usage: gots project remove <id>\n")
      return 2
    }
    const removed = await removeProject(home, id)
    if (!removed) {
      process.stderr.write(`Project not found: ${id}\n`)
      return 1
    }
    process.stdout.write(`Removed project ${id}. Files on disk were left untouched.\n`)
    return 0
  }

  process.stderr.write("Usage: gots project <add|list|remove> ...\n")
  return 2
}

function parsePort(args: string[]): number | null {
  const portRaw = firstFlag(args, "--port") ?? "8765"
  const port = Number(portRaw)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    process.stderr.write(`Error: invalid port ${portRaw}\n`)
    return null
  }
  return port
}

const SERVICE_ACTIONS = new Set<ServiceAction>(["install", "uninstall", "start", "stop", "status"])

async function cmdService(args: string[]): Promise<number> {
  const action = args[0] as ServiceAction | undefined
  if (!action || !SERVICE_ACTIONS.has(action)) {
    process.stderr.write(
      "Usage: gots service <install|uninstall|start|stop|status> [--port 8765]\n",
    )
    return 2
  }
  const port = parsePort(args.slice(1))
  if (port === null) return 2
  const entryPath = fileURLToPath(import.meta.url)
  const result = await runServiceCommand(action, {
    home: defaultGotsHome(),
    port,
    entryPath,
  })
  const stream = result.ok ? process.stdout : process.stderr
  stream.write(`${result.message}\n`)
  return result.ok ? 0 : 1
}

async function cmdStatus(args: string[]): Promise<number> {
  const port = parsePort(args)
  if (port === null) return 2
  const report = await collectStatus({ home: defaultGotsHome(), port })
  process.stdout.write(formatStatus(report))
  return 0
}

async function cmdDoctor(args: string[]): Promise<number> {
  const port = parsePort(args)
  if (port === null) return 2
  const report = await runDoctor({ home: defaultGotsHome(), port })
  process.stdout.write(formatDoctor(report))
  return report.ok ? 0 : 1
}

async function cmdUpdate(args: string[]): Promise<number> {
  const from = firstFlag(args, "--from")
  if (from !== undefined && from !== "npm" && from !== "github") {
    process.stderr.write("Usage: gots update [--from npm|github] [--ref REF] [--force]\n")
    return 2
  }
  const result = await runUpdate({
    entryPath: fileURLToPath(import.meta.url),
    from,
    ref: firstFlag(args, "--ref"),
    force: args.includes("--force"),
    log: (line) => process.stdout.write(`${line}\n`),
  })
  const stream = result.ok ? process.stdout : process.stderr
  stream.write(`${result.message}\n`)
  return result.ok ? 0 : 1
}

async function cmdKey(args: string[]): Promise<number> {
  if (args[0] !== "rotate") {
    process.stderr.write("Usage: gots key rotate\n")
    return 2
  }
  const home = defaultGotsHome()
  const keys = await rotateKeys(home)
  process.stdout.write(
    `Rotated keys for: ${Object.keys(keys).join(", ")}. Devices must link again.\n`,
  )
  return 0
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2)
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(HELP)
    return
  }
  if (command === "--version" || command === "-v") {
    process.stdout.write(versionReport(fileURLToPath(import.meta.url)))
    return
  }
  if (command === "link") {
    process.exitCode = await cmdLink(rest)
    return
  }
  if (command === "serve") {
    process.exitCode = await cmdServe(rest)
    return
  }
  if (command === "service") {
    process.exitCode = await cmdService(rest)
    return
  }
  if (command === "project") {
    process.exitCode = await cmdProject(rest)
    return
  }
  if (command === "status") {
    process.exitCode = await cmdStatus(rest)
    return
  }
  if (command === "doctor") {
    process.exitCode = await cmdDoctor(rest)
    return
  }
  if (command === "key") {
    process.exitCode = await cmdKey(rest)
    return
  }
  if (command === "update") {
    process.exitCode = await cmdUpdate(rest)
    return
  }
  if (command === "logs") {
    process.exitCode = await cmdLogs(rest)
    return
  }
  process.stderr.write(`Unknown command: ${command}\n\n${HELP}`)
  process.exitCode = 2
}

void main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
