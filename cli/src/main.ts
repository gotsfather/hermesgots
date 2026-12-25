#!/usr/bin/env node
import os from "node:os"
import readline from "node:readline/promises"
import { ClaudeAgent } from "./agents/claude.ts"
import { FakeAgent } from "./agents/fake.ts"
import type { Agent } from "./agents/types.ts"
import { startServer } from "./api/serve.ts"
import { detectInstalledAgents } from "./link/agents.ts"
import { rotateKeys, runLink } from "./link/link.ts"
import type { AgentKind } from "./model/types.ts"
import { HostStore } from "./store/host-store.ts"
import { defaultGotsHome } from "./store/paths.ts"

const HELP = `Usage: gots <command> [options]

Commands:
  link [--url URL] [--origin URL]... [--default claude|codex] [--yes]
      Find installed agents, generate keys, save host config, and print a link + QR code.
  serve [--port 8765]
      Run the loopback HTTP service in the foreground.
  key rotate
      Replace all profile API keys. Linked devices must link again.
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

async function promptLine(question: string, fallback: string): Promise<string> {
  if (!process.stdin.isTTY) return fallback
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    const answer = (await rl.question(`${question} [${fallback}]: `)).trim()
    return answer || fallback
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

  const fallbackUrl = `http://${os.hostname()}:8765`
  const url =
    firstFlag(args, "--url") ??
    (assumeYes ? fallbackUrl : await promptLine("Public HTTPS URL for this host", fallbackUrl))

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
  if (command === "link") {
    process.exitCode = await cmdLink(rest)
    return
  }
  if (command === "serve") {
    process.exitCode = await cmdServe(rest)
    return
  }
  if (command === "key") {
    process.exitCode = await cmdKey(rest)
    return
  }
  process.stderr.write(`Unknown command: ${command}\n\n${HELP}`)
  process.exitCode = 2
}

void main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(1)
})
