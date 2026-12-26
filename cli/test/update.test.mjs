import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"

import { CLI_VERSION } from "../src/model/types.ts"
import { installKind, runUpdate } from "../src/update/update.ts"

/** A stand-in for npm, systemctl and launchctl that records each call. */
async function fakeTools({ published = null, installedVersion = "0.2.0", fail = {} } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "gots-update-"))
  const globalRoot = path.join(root, "global", "node_modules")
  const installDir = path.join(globalRoot, "@hermesgots", "cli")
  const userHome = path.join(root, "home")
  await mkdir(userHome, { recursive: true })
  const calls = []
  const exec = async (command, args) => {
    const call = [command, ...args].join(" ")
    calls.push(call)
    for (const [prefix, stderr] of Object.entries(fail)) {
      if (call.startsWith(prefix)) throw Object.assign(new Error("failed"), { stderr })
    }
    if (call === "npm view @hermesgots/cli version") {
      if (!published) throw Object.assign(new Error("404"), { stderr: "npm error code E404" })
      return { stdout: `${published}\n`, stderr: "" }
    }
    if (call === "npm root -g") return { stdout: `${globalRoot}\n`, stderr: "" }
    if (command === "npm" && args[0] === "pack") {
      const dest = args[args.indexOf("--pack-destination") + 1]
      await writeFile(path.join(dest, "hermesgots-cli-0.2.0.tgz"), "tgz")
      return { stdout: JSON.stringify([{ filename: "hermesgots-cli-0.2.0.tgz" }]), stderr: "" }
    }
    if (command === "npm" && args[0] === "install") {
      await mkdir(installDir, { recursive: true })
      await writeFile(
        path.join(installDir, "package.json"),
        JSON.stringify({ name: "@hermesgots/cli", version: installedVersion }),
      )
    }
    return { stdout: "", stderr: "" }
  }
  return {
    exec,
    calls,
    userHome,
    installDir,
    entry: path.join(installDir, "cli", "dist", "main.js"),
    cleanup: () => rm(root, { recursive: true, force: true }),
  }
}

async function installUnit(userHome, entry) {
  const dir = path.join(userHome, ".config", "systemd", "user")
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, "gots.service"), `ExecStart=/usr/bin/node ${entry} serve\n`)
}

test("how gots was installed is read from where it runs", () => {
  assert.equal(installKind("/usr/lib/node_modules/@hermesgots/cli/cli/dist/main.js"), "global")
  assert.equal(
    installKind("/home/me/.npm/_npx/ab12/node_modules/@hermesgots/cli/cli/dist/main.js"),
    "npx",
  )
  assert.equal(installKind("/home/me/src/hermesgots/cli/dist/main.js"), "checkout")
})

test("before npm publishing it builds from GitHub, installs the package file and restarts the service", async () => {
  const tools = await fakeTools()
  try {
    await installUnit(tools.userHome, tools.entry)
    const result = await runUpdate({
      entryPath: tools.entry,
      exec: tools.exec,
      platform: "linux",
      userHome: tools.userHome,
    })
    assert.equal(result.ok, true, result.message)
    const pack = tools.calls.find((c) => c.startsWith("npm pack"))
    assert.match(pack, /^npm pack github:gotsfather\/hermesgots --pack-destination \S+ --json$/)
    const install = tools.calls.find((c) => c.startsWith("npm install -g"))
    assert.match(install, /hermesgots-cli-0\.2\.0\.tgz$/)
    assert.ok(tools.calls.includes("systemctl --user restart gots.service"))
    assert.match(result.message, /Updated gots to 0\.2\.0 from GitHub gotsfather\/hermesgots/)
    assert.match(result.message, /Restarted gots\.service/)
  } finally {
    await tools.cleanup()
  }
})

test("--ref picks a GitHub branch, and a failed build says why without installing", async () => {
  const tools = await fakeTools({ fail: { "npm pack": "npm error could not find branch nope" } })
  try {
    const result = await runUpdate({
      entryPath: tools.entry,
      exec: tools.exec,
      from: "github",
      ref: "nope",
      platform: "linux",
      userHome: tools.userHome,
    })
    assert.equal(result.ok, false)
    assert.match(result.message, /could not find branch nope/)
    assert.ok(tools.calls.some((c) => c.startsWith("npm pack github:gotsfather/hermesgots#nope")))
    assert.equal(
      tools.calls.some((c) => c.startsWith("npm install")),
      false,
    )
    assert.equal(tools.calls.includes("npm view @hermesgots/cli version"), false)
  } finally {
    await tools.cleanup()
  }
})

test("once published it installs from npm, and does nothing when already on the latest", async () => {
  const newer = await fakeTools({ published: "9.9.9", installedVersion: "9.9.9" })
  try {
    const result = await runUpdate({
      entryPath: newer.entry,
      exec: newer.exec,
      platform: "linux",
      userHome: newer.userHome,
    })
    assert.equal(result.ok, true, result.message)
    assert.ok(newer.calls.includes("npm install -g @hermesgots/cli@9.9.9"))
    assert.equal(
      newer.calls.some((c) => c.startsWith("npm pack")),
      false,
    )
    // No service is installed, so none is restarted.
    assert.equal(
      newer.calls.some((c) => c.startsWith("systemctl")),
      false,
    )
    assert.match(result.message, /Updated gots to 9\.9\.9 from npm\./)
  } finally {
    await newer.cleanup()
  }

  const same = await fakeTools({ published: CLI_VERSION })
  try {
    const result = await runUpdate({
      entryPath: same.entry,
      exec: same.exec,
      platform: "linux",
      userHome: same.userHome,
    })
    assert.equal(result.ok, true)
    assert.match(result.message, /is the latest version/)
    assert.equal(
      same.calls.some((c) => c.startsWith("npm install")),
      false,
    )
  } finally {
    await same.cleanup()
  }
})

test("a checkout is told to pull, and --from npm before publishing is refused", async () => {
  const tools = await fakeTools()
  try {
    const checkout = await runUpdate({
      entryPath: "/home/me/src/hermesgots/cli/dist/main.js",
      exec: tools.exec,
    })
    assert.equal(checkout.ok, false)
    assert.match(checkout.message, /checkout at \/home\/me\/src\/hermesgots/)
    assert.equal(tools.calls.length, 0)

    const early = await runUpdate({ entryPath: tools.entry, exec: tools.exec, from: "npm" })
    assert.equal(early.ok, false)
    assert.match(early.message, /isn't on npm yet/)
  } finally {
    await tools.cleanup()
  }
})

test("a service on another copy is left alone with a pointer, and macOS restarts through launchd", async () => {
  const tools = await fakeTools()
  try {
    await installUnit(
      tools.userHome,
      "/home/me/.npm/_npx/ab12/node_modules/@hermesgots/cli/cli/dist/main.js",
    )
    const linux = await runUpdate({
      entryPath: tools.entry,
      exec: tools.exec,
      platform: "linux",
      userHome: tools.userHome,
    })
    assert.equal(linux.ok, true)
    assert.equal(
      tools.calls.some((c) => c.startsWith("systemctl")),
      false,
    )
    assert.match(linux.message, /gots service install/)

    const agents = path.join(tools.userHome, "Library", "LaunchAgents")
    await mkdir(agents, { recursive: true })
    await writeFile(
      path.join(agents, "dev.hermesgots.cli.plist"),
      `<string>${tools.entry}</string>`,
    )
    const mac = await runUpdate({
      entryPath: tools.entry,
      exec: tools.exec,
      platform: "darwin",
      userHome: tools.userHome,
      uid: 501,
    })
    assert.equal(mac.ok, true)
    assert.ok(tools.calls.includes("launchctl kickstart -k gui/501/dev.hermesgots.cli"))
    assert.match(mac.message, /Restarted dev\.hermesgots\.cli/)
  } finally {
    await tools.cleanup()
  }
})
