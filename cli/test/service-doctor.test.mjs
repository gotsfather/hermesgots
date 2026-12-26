import assert from "node:assert/strict"
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import { collectStatus, formatStatus } from "../src/diagnostics/status.ts"
import { formatDoctor, runDoctor, TESTED_CLAUDE_VERSION } from "../src/diagnostics/doctor.ts"
import { runLink } from "../src/link/link.ts"
import { renderLaunchdPlist, renderSystemdUnit, runServiceCommand } from "../src/service/manager.ts"
import { HostStore } from "../src/store/host-store.ts"
import { configPath, jobsPath, keysPath, profileDir } from "../src/store/paths.ts"
import { ensurePrivateDir } from "../src/store/fs.ts"

test("service manager: Linux systemd unit install prints lingering note and never runs loginctl", async () => {
  const userHome = await mkdtemp(path.join(os.tmpdir(), "gots-cli-t10-linux-"))
  const home = path.join(userHome, ".gots")
  const executed = []
  const exec = async (cmd, args) => {
    executed.push([cmd, ...args])
    return { stdout: cmd === "systemctl" && args.includes("status") ? "active" : "", stderr: "" }
  }
  try {
    const unit = renderSystemdUnit({
      nodePath: "/usr/bin/node",
      entryPath: "/opt/gots/dist/main.js",
      port: 8765,
      home,
    })
    assert.match(unit, /ExecStart=\/usr\/bin\/node \/opt\/gots\/dist\/main\.js serve --port 8765/)
    assert.match(unit, /Environment=GOTS_HOME=/)
    assert.match(unit, /WantedBy=default\.target/)

    const installed = await runServiceCommand("install", {
      platform: "linux",
      userHome,
      home,
      port: 8765,
      nodePath: "/usr/bin/node",
      entryPath: "/opt/gots/dist/main.js",
      user: "alice",
      exec,
    })
    assert.match(installed.message, /loginctl enable-linger alice/)
    assert.match(installed.message, /logout/i)
    assert.equal(
      executed.some(([cmd]) => cmd === "loginctl"),
      false,
      "must never invoke loginctl silently",
    )
    const unitFile = await readFile(
      path.join(userHome, ".config", "systemd", "user", "gots.service"),
      "utf8",
    )
    assert.equal(unitFile, unit)

    for (const action of ["start", "stop", "status", "uninstall"]) {
      const out = await runServiceCommand(action, {
        platform: "linux",
        userHome,
        home,
        port: 8765,
        nodePath: "/usr/bin/node",
        entryPath: "/opt/gots/dist/main.js",
        exec,
      })
      assert.equal(out.ok, true)
    }
    assert.equal(
      executed.some(([cmd]) => cmd === "loginctl"),
      false,
    )
  } finally {
    await rm(userHome, { recursive: true, force: true })
  }
})

test("service manager: macOS launchd plist generation and lifecycle commands", async () => {
  const userHome = await mkdtemp(path.join(os.tmpdir(), "gots-cli-t10-mac-"))
  const home = path.join(userHome, ".gots")
  const executed = []
  const exec = async (cmd, args) => {
    executed.push([cmd, ...args])
    return { stdout: "", stderr: "" }
  }
  try {
    const plist = renderLaunchdPlist({
      nodePath: "/usr/local/bin/node",
      entryPath: "/opt/gots/dist/main.js",
      port: 8765,
      home,
      logDir: path.join(home, "logs"),
    })
    assert.match(plist, /<key>Label<\/key>\s*<string>dev\.hermesgots\.cli<\/string>/)
    assert.match(plist, /<key>ProgramArguments<\/key>/)
    assert.match(plist, /<key>RunAtLoad<\/key>\s*<true\/>/)
    assert.match(plist, /<key>KeepAlive<\/key>\s*<true\/>/)

    const installed = await runServiceCommand("install", {
      platform: "darwin",
      userHome,
      home,
      port: 8765,
      nodePath: "/usr/local/bin/node",
      entryPath: "/opt/gots/dist/main.js",
      exec,
    })
    assert.equal(installed.ok, true)
    assert.ok(executed.some(([cmd]) => cmd === "launchctl"))

    for (const action of ["start", "stop", "status", "uninstall"]) {
      const out = await runServiceCommand(action, {
        platform: "darwin",
        userHome,
        home,
        port: 8765,
        nodePath: "/usr/local/bin/node",
        entryPath: "/opt/gots/dist/main.js",
        exec,
      })
      assert.equal(out.ok, true)
    }

    const unsupported = await runServiceCommand("install", {
      platform: "win32",
      userHome,
      home,
      port: 8765,
      nodePath: "node",
      entryPath: "main.js",
      exec,
    })
    assert.equal(unsupported.ok, false)
    assert.match(unsupported.message, /linux|macos|unsupported/i)
  } finally {
    await rm(userHome, { recursive: true, force: true })
  }
})

test("status reports url, health, agents, live runs, next routine, and never leaks API keys", async () => {
  const userHome = await mkdtemp(path.join(os.tmpdir(), "gots-cli-t10-status-"))
  const home = path.join(userHome, ".gots")
  try {
    const linked = await runLink({
      home,
      url: "https://box.example",
      origins: [],
      detectAgents: async () => [
        { kind: "claude", path: "/usr/bin/claude", version: TESTED_CLAUDE_VERSION },
      ],
    })
    await ensurePrivateDir(profileDir(home, "default"))
    await writeFile(
      jobsPath(home, "default"),
      JSON.stringify({
        schema: 1,
        jobs: [
          {
            id: "job_1",
            name: "Morning brief",
            enabled: true,
            next_run_at: "2026-12-27T09:00:00.000Z",
          },
        ],
        runs: [],
      }),
      { mode: 0o600 },
    )

    const report = await collectStatus({
      home,
      userHome,
      port: 8765,
      store: await HostStore.open(home),
      detectAgents: async () => [
        { kind: "claude", path: "/usr/bin/claude", version: TESTED_CLAUDE_VERSION },
      ],
      fetchFn: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    })
    const text = formatStatus(report)
    assert.match(text, /https:\/\/box\.example/)
    assert.match(text, /running|healthy/i)
    assert.match(text, /claude/i)
    assert.match(text, /2026-12-27T09:00:00\.000Z/)
    assert.equal(text.includes(linked.defaultKey), false, "status must never leak API keys")
  } finally {
    await rm(userHome, { recursive: true, force: true })
  }
})

test("doctor verifies node, agents, git, file permissions (fails on 0644), health, HTTPS, and never leaks keys", async () => {
  const userHome = await mkdtemp(path.join(os.tmpdir(), "gots-cli-t10-doc-"))
  const home = path.join(userHome, ".gots")
  try {
    const linked = await runLink({
      home,
      url: "https://box.example",
      origins: [],
      detectAgents: async () => [
        { kind: "claude", path: "/usr/bin/claude", version: TESTED_CLAUDE_VERSION },
      ],
    })
    await chmod(configPath(home), 0o600)
    await chmod(keysPath(home), 0o600)

    const okReport = await runDoctor({
      home,
      userHome,
      port: 8765,
      nodeVersion: "22.23.5",
      detectAgents: async () => [
        { kind: "claude", path: "/usr/bin/claude", version: TESTED_CLAUDE_VERSION },
      ],
      checkGit: async () => "git version 2.43.0",
      fetchFn: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    })
    assert.equal(okReport.ok, true)
    const okText = formatDoctor(okReport)
    assert.equal(okText.includes(linked.defaultKey), false)

    // Loosen keys.json permissions to 0644 -> doctor MUST fail permissions check.
    await chmod(keysPath(home), 0o644)
    const badPerm = await runDoctor({
      home,
      userHome,
      port: 8765,
      nodeVersion: "22.23.5",
      detectAgents: async () => [{ kind: "claude", path: "/usr/bin/claude", version: "9.9.9" }],
      checkGit: async () => "git version 2.43.0",
      fetchFn: async (url) => {
        if (String(url).startsWith("https://")) throw new Error("unreachable")
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      },
    })
    assert.equal(badPerm.ok, false)
    assert.ok(badPerm.checks.some((c) => c.name === "permissions" && c.level === "fail"))
    assert.ok(badPerm.checks.some((c) => c.name === "claude_version" && c.level === "warn"))
    assert.ok(badPerm.checks.some((c) => c.name === "https_reachability" && c.level === "warn"))
    assert.equal(formatDoctor(badPerm).includes(linked.defaultKey), false)
  } finally {
    await rm(userHome, { recursive: true, force: true })
  }
})

test("service manager warns when installing a service pointing into npm _npx cache", async () => {
  const userHome = await mkdtemp(path.join(os.tmpdir(), "gots-cli-t10-npx-"))
  const home = path.join(userHome, ".gots")
  const exec = async () => ({ stdout: "", stderr: "" })
  try {
    const installed = await runServiceCommand("install", {
      platform: "linux",
      userHome,
      home,
      port: 8765,
      nodePath: "/usr/bin/node",
      entryPath: "/home/alice/.npm/_npx/abc123/node_modules/@hermesgots/cli/cli/dist/main.js",
      user: "alice",
      exec,
    })
    assert.equal(installed.ok, true)
    assert.match(installed.message, /_npx/)
    assert.match(installed.message, /npm install -g/)
  } finally {
    await rm(userHome, { recursive: true, force: true })
  }
})

test("root package.json enables npx <repo-url> and stays in sync with cli/package.json", async () => {
  const rootPkgPath = new URL("../../package.json", import.meta.url)
  const cliPkgPath = new URL("../package.json", import.meta.url)
  const rootPkg = JSON.parse(await readFile(rootPkgPath, "utf8"))
  const cliPkg = JSON.parse(await readFile(cliPkgPath, "utf8"))

  assert.equal(rootPkg.private, true)
  assert.equal(rootPkg.type, "module")
  assert.deepEqual(rootPkg.bin, { gots: "./cli/dist/main.js" })
  assert.ok(Array.isArray(rootPkg.files) && rootPkg.files.includes("cli/dist"))
  assert.ok(rootPkg.files.includes("cli/README.md"))
  assert.equal(typeof rootPkg.scripts?.prepare, "string")
  assert.doesNotMatch(rootPkg.scripts.prepare, /\bpnpm\b/)
  assert.equal(rootPkg.version, cliPkg.version)
  assert.equal(rootPkg.engines?.node, cliPkg.engines?.node)
  assert.deepEqual(rootPkg.dependencies, cliPkg.dependencies)

  assert.equal(typeof cliPkg.scripts?.prepare, "string")
  assert.doesNotMatch(cliPkg.scripts.prepare, /\bpnpm\b/)
})
