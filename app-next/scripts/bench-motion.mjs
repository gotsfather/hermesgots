#!/usr/bin/env node
/**
 * The motion bench: one deterministic page, two switches, the same numbers before and after a
 * change. It measures frame pacing, DOM growth and JS heap; `--write-baseline` records the run, and
 * a plain run reads it and fails on a structural regression or a large pacing/heap regression.
 *
 * Usage, from app-next:
 *   pnpm bench:motion
 *   pnpm bench:motion --write-baseline
 *   CHROME_PATH=/path/to/chrome pnpm bench:motion
 *
 * It builds the bench fixture with Vite, serves it, drives Chromium over CDP and leaves no files
 * outside `bench/motion/dist` (which git ignores).
 */
import { spawn, execFileSync } from "node:child_process"
import { createServer } from "node:http"
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, extname, join, normalize, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const DIST = join(ROOT, "bench/motion/dist")
const BASELINE = join(ROOT, "bench/motion/baseline.json")
const baselinePath = () => resolve(ROOT, option("baseline") ?? BASELINE)
const VIEWPORT = { width: 1280, height: 800 }
const CYCLES = 8
const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name) => {
  const at = args.indexOf(`--${name}`)
  return at >= 0 ? args[at + 1] : undefined
}

const scenarios = [
  {
    id: "bot-switch",
    kind: "bot",
    title: "Bot switch Hermes ↔ Scout",
    path: "/bot/p1/chat",
    list: "first",
    self: "p1",
    other: "p2",
  },
  {
    id: "settings-step",
    kind: "settings",
    title: "Settings list ↔ Appearance",
    path: "/bot/p1/settings",
    list: "first",
    label: "Appearance",
  },
  {
    id: "top-level",
    kind: "top-level",
    title: "Sidebar places and Settings",
    path: "/bot/p1/chat",
    list: "first",
  },
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "/opt/hermes/tools/chromium-1254/chrome-linux64/chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean)
  return candidates.find((one) => existsSync(one))
}

function build() {
  console.log("building bench fixture…")
  execFileSync("pnpm", ["exec", "vite", "build", "--config", "vite.bench.config.ts", "--mode", "native"], {
    cwd: ROOT,
    stdio: "inherit",
  })
}

function serve() {
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
  }
  return new Promise((resolveServer, reject) => {
    const server = createServer((req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url, "http://bench").pathname)
        let file = normalize(join(DIST, pathname))
        if (!file.startsWith(DIST)) throw new Error("outside dist")
        if (!existsSync(file) || !statSync(file).isFile()) file = join(DIST, "bench/motion.html")
        res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" })
        res.end(readFileSync(file))
      } catch {
        res.writeHead(404).end("not found")
      }
    })
    server.on("error", reject)
    server.listen(0, "127.0.0.1", () => resolveServer({ server, port: server.address().port }))
  })
}

class CDP {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message))
        else resolve(msg.result)
      }
    })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async evaluate(expression) {
    const out = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.text ?? "evaluate failed")
    return out.result?.value
  }
}

async function launchChrome() {
  const chrome = chromePath()
  if (!chrome) {
    throw new Error(
      "No Chromium found. Set CHROME_PATH to a Chrome/Chromium binary, or install one, then rerun.",
    )
  }
  const port = 9400 + Math.floor(Math.random() * 400)
  const profile = join(tmpdir(), `gots-motion-bench-${process.pid}-${port}`)
  rmSync(profile, { recursive: true, force: true })
  const child = spawn(
    chrome,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  )
  for (let i = 0; i < 120; i += 1) {
    try {
      const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json())
      const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())
      const page = targets.find((one) => one.type === "page")
      if (page) return { child, profile, port, browser: version.Browser, page }
    } catch {}
    await sleep(100)
  }
  child.kill()
  throw new Error("Chromium did not open its debug port")
}

async function openPage(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolveOpen, reject) => {
    ws.addEventListener("open", resolveOpen, { once: true })
    ws.addEventListener("error", reject, { once: true })
  })
  const cdp = new CDP(ws)
  await cdp.send("Page.enable")
  await cdp.send("Runtime.enable")
  await cdp.send("Performance.enable")
  await cdp.send("HeapProfiler.enable")
  await cdp.send("Page.bringToFront")
  return cdp
}

async function until(cdp, expression, words, timeout = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (await cdp.evaluate(`Boolean(${expression})`)) return
    await sleep(100)
  }
  throw new Error(`timed out waiting for ${words}`)
}

const listExpr = (which) =>
  which === "last"
    ? `([...document.querySelectorAll('[role="tablist"][aria-label="Which threads"]')].at(-1))`
    : `document.querySelector('[role="tablist"][aria-label="Which threads"]')`

const clickExpr = (which, label) =>
  `(() => { const list = ${listExpr(which)}; const tab = [...list.querySelectorAll('[role="tab"]')].find((one) => one.textContent.includes(${JSON.stringify(label)})); if (!tab) throw new Error("no ${label} tab"); tab.click(); return true })()`

const trackExpr = (which) =>
  which === "last"
    ? `([...document.querySelectorAll('[data-thread-track]')].at(-1))`
    : `document.querySelector('[data-thread-track]')`

const paneStats = (which) => `(() => {
  const track = ${trackExpr(which)};
  return {
    panes: track ? track.querySelectorAll('[data-thread-pane]').length : 0,
    track: track ? 1 : 0,
    nodes: document.querySelectorAll('*').length,
  };
})()`

async function heap(cdp) {
  await cdp.send("HeapProfiler.collectGarbage")
  await sleep(80)
  const out = await cdp.send("Runtime.getHeapUsage")
  return out.usedSize
}

async function startFrames(cdp, which) {
  await cdp.evaluate(`window.__motionFrames = []; window.__motionOn = true; window.__motionLast = performance.now(); window.__motionRaf = requestAnimationFrame(function tick(now) {
    const target = ${trackExpr(which)};
    window.__motionFrames.push({ t: now, dt: now - window.__motionLast, nodes: document.querySelectorAll('*').length, panes: target ? target.querySelectorAll('[data-thread-pane]').length : 0 });
    window.__motionLast = now;
    if (window.__motionOn) window.__motionRaf = requestAnimationFrame(tick);
  })`)
}

async function stopFrames(cdp) {
  return cdp.evaluate(`(() => { window.__motionOn = false; cancelAnimationFrame(window.__motionRaf); return window.__motionFrames })()`)
}

async function measureSwitch(cdp, which, label) {
  await startFrames(cdp, which)
  await cdp.evaluate(clickExpr(which, label))
  await sleep(700)
  return stopFrames(cdp)
}

async function openRoster(cdp) {
  await cdp.evaluate(`document.querySelector('.m-side [aria-label$="Switch bots"]')?.click()`)
  await until(cdp, `document.querySelector('[role="dialog"][aria-label="Switch bots"]')`, "Roster")
  await sleep(120)
}

async function pickBot(cdp, id, wait = 700) {
  await openRoster(cdp)
  await cdp.evaluate(`document.querySelector('[data-bot-id="${id}"]')?.click()`)
  await sleep(wait)
}

async function measureBot(cdp, which, id) {
  await openRoster(cdp)
  await startFrames(cdp, which)
  await cdp.evaluate(`document.querySelector('[data-bot-id="${id}"]')?.click()`)
  await sleep(700)
  return stopFrames(cdp)
}

const settingsButton = (label) =>
  `[...document.querySelectorAll('main button')].find((one) => one.textContent.includes(${JSON.stringify(label)}))`

async function waitForSettingsList(cdp, label) {
  await until(cdp, settingsButton(label), "the Settings list")
}

async function measureSettingsForward(cdp, label) {
  await startFrames(cdp, "first")
  await cdp.evaluate(`(() => { const button = ${settingsButton(label)}; if (!button) throw new Error("no ${label} row"); button.click(); return true })()`)
  await until(cdp, `location.pathname.endsWith('/settings/${label.toLowerCase()}')`, "the option page")
  await sleep(700)
  return stopFrames(cdp)
}

async function measureSettingsBack(cdp) {
  await startFrames(cdp, "first")
  await cdp.evaluate(`(() => { const back = document.querySelector('main [aria-label^="Back"]'); if (!back) throw new Error("no Settings Back"); back.click(); return true })()`)
  await until(cdp, `location.pathname.endsWith('/settings')`, "the Settings list")
  await sleep(700)
  return stopFrames(cdp)
}

const pageState = `(() => {
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try { return [...sheet.cssRules] } catch { return [] }
  });
  const clip = rules.some((rule) =>
    rule.selectorText?.includes('::view-transition-group(hub-page)') && rule.style?.overflow === 'clip'
  );
  return {
    path: location.pathname,
    sidebar: Boolean(document.querySelector('aside[aria-label="Sidebar"]')),
    clip,
  };
})()`

const placeExpr = (name) =>
  `([...document.querySelectorAll('nav[aria-label="Places"] button')].find((one) => (one.getAttribute('aria-label') || one.textContent || '').includes(${JSON.stringify(name)})))`

const topLevelActions = [
  { label: "Threads", click: `document.querySelector('[data-more-place="threads"]')`, path: "/bot/p1/threads" },
  { label: "Canvas", click: placeExpr("Canvas"), path: "/bot/p1/canvas" },
  {
    label: "Settings",
    click: `document.querySelector('aside[aria-label="Sidebar"] button[aria-label="Settings"]')`,
    path: "/bot/p1/settings",
  },
  {
    label: "Chat",
    click: placeExpr("Chat"),
    path: "/bot/p1/chat",
  },
]

async function measureTopLevel(cdp, action) {
  if (action.label === "Threads") {
    await cdp.evaluate(`(() => {
      if (!document.querySelector('[data-more-place="threads"]'))
        document.querySelector('nav[aria-label="Places"] button[aria-label^="More"]')?.click()
    })()`)
    await until(cdp, `Boolean(${action.click})`, "Threads is visible in More")
    await sleep(220)
  }
  await startFrames(cdp, "first")
  await cdp.evaluate(
    `(() => { const target = ${action.click}; if (!target) throw new Error("no ${action.label} destination"); target.click(); return true })()`,
  )
  await until(cdp, `location.pathname === ${JSON.stringify(action.path)}`, `the ${action.label} page`)
  await sleep(700)
  return stopFrames(cdp)
}

function frameStats(frames) {
  const dts = frames.map((one) => one.dt).filter((dt) => dt > 0)
  const sorted = [...dts].sort((a, b) => a - b)
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))] ?? 0
  return {
    count: frames.length,
    p50: Math.round(at(0.5) * 10) / 10,
    p95: Math.round(at(0.95) * 10) / 10,
    max: Math.round((sorted.at(-1) ?? 0) * 10) / 10,
    dropped: dts.filter((dt) => dt > 25).length,
    nodesMax: Math.max(0, ...frames.map((one) => one.nodes)),
    panesMax: Math.max(0, ...frames.map((one) => one.panes)),
  }
}

async function runScenario(cdp, scenario) {
  const url = `http://127.0.0.1:${globalThis.__motionPort}/bench/motion.html?path=${encodeURIComponent(scenario.path)}`
  await cdp.send("Page.navigate", { url })
  await until(cdp, `document.querySelector('[data-thread-track]')`, "the switch's track")
  await sleep(600)
  // Warm the page: compile and first layout are not the animation.
  if (scenario.kind === "bot") {
    await pickBot(cdp, scenario.other, 500)
    await pickBot(cdp, scenario.self, 500)
  } else if (scenario.kind === "settings") {
    await waitForSettingsList(cdp, scenario.label)
    await measureSettingsForward(cdp, scenario.label)
    await measureSettingsBack(cdp)
  } else if (scenario.kind === "top-level") {
    for (const action of topLevelActions) await measureTopLevel(cdp, action)
  } else {
    await cdp.evaluate(clickExpr(scenario.list, "All threads"))
    await sleep(500)
    await cdp.evaluate(clickExpr(scenario.list, "Today"))
    await sleep(500)
  }

  const nodesBefore = await cdp.evaluate("document.querySelectorAll('*').length")
  const heapBefore = await heap(cdp)
  const allFrames =
    scenario.kind === "bot"
      ? [
          ...(await measureBot(cdp, scenario.list, scenario.other)),
          ...(await measureBot(cdp, scenario.list, scenario.self)),
        ]
      : scenario.kind === "settings"
        ? [
            ...(await measureSettingsForward(cdp, scenario.label)),
            ...(await measureSettingsBack(cdp)),
          ]
        : scenario.kind === "top-level"
          ? [
              ...(await measureTopLevel(cdp, topLevelActions[0])),
              ...(await measureTopLevel(cdp, topLevelActions[1])),
              ...(await measureTopLevel(cdp, topLevelActions[2])),
              ...(await measureTopLevel(cdp, topLevelActions[3])),
            ]
          : [
              ...(await measureSwitch(cdp, scenario.list, "All threads")),
              ...(await measureSwitch(cdp, scenario.list, "Today")),
            ]
  const frames = frameStats(allFrames)
  const after = await cdp.evaluate(paneStats(scenario.list))
  const nodesAfter = after.nodes

  // Repeated switches catch a pane or listener left mounted after the first one.
  if (scenario.kind === "bot") {
    for (let i = 0; i < CYCLES; i += 1)
      await pickBot(cdp, i % 2 === 0 ? scenario.other : scenario.self, 450)
  } else if (scenario.kind === "settings") {
    for (let i = 0; i < CYCLES; i += 1) {
      await measureSettingsForward(cdp, scenario.label)
      await measureSettingsBack(cdp)
    }
  } else if (scenario.kind === "top-level") {
    for (let i = 0; i < CYCLES; i += 1)
      for (const action of topLevelActions) await measureTopLevel(cdp, action)
  } else {
    for (let i = 0; i < CYCLES; i += 1) {
      await cdp.evaluate(clickExpr(scenario.list, i % 2 === 0 ? "All threads" : "Today"))
      await sleep(450)
    }
    await cdp.evaluate(clickExpr(scenario.list, "Today"))
    await sleep(450)
  }
  const cyclic = await cdp.evaluate(paneStats(scenario.list))
  const nodesAfterCycles = cyclic.nodes
  const heapAfterCycles = await heap(cdp)
  const page =
    scenario.kind === "settings" || scenario.kind === "top-level"
      ? await cdp.evaluate(pageState)
      : null

  return {
    kind: scenario.kind,
    p95: frames.p95,
    max: frames.max,
    dropped: frames.dropped,
    frames: frames.count,
    nodesBefore,
    nodesMax: frames.nodesMax,
    nodesAfter,
    nodesAfterCycles,
    cycleGrowth: nodesAfterCycles - nodesBefore,
    heapBefore,
    heapAfterCycles,
    heapGrowth: heapAfterCycles - heapBefore,
    panesMax: frames.panesMax,
    panesAfter: cyclic.panes,
    trackAfter: cyclic.track,
    ...(page ? { pagePath: page.path, sidebar: page.sidebar, sidebarClip: page.clip } : {}),
  }
}

function check(baseline, results) {
  const failures = []
  for (const [id, run] of Object.entries(results)) {
    const base = baseline.scenarios?.[id]
    if (!base) {
      failures.push(`${id}: no baseline entry`)
      continue
    }
    if (run.kind === "tabs" && run.panesMax < 2)
      failures.push(`${id}: measured ${run.panesMax} pane(s) during the slide, expected 2`)
    if (run.kind === "settings") {
      if (!run.sidebar) failures.push(`${id}: the Settings page lost its sidebar`)
      if (!run.sidebarClip) failures.push(`${id}: the Settings page snapshots are not clipped to the page`)
      if (run.pagePath !== "/bot/p1/settings")
        failures.push(`${id}: ended on ${run.pagePath}, expected the Settings list`)
    }
    if (run.kind === "top-level") {
      if (!run.sidebar) failures.push(`${id}: a top-level page lost the sidebar`)
      if (run.pagePath !== "/bot/p1/chat")
        failures.push(`${id}: ended on ${run.pagePath}, expected Chat`)
    }
    if (run.panesAfter !== 1 || run.trackAfter !== 1)
      failures.push(`${id}: expected one resting pane and one track, got ${run.panesAfter}/${run.trackAfter}`)
    if (run.cycleGrowth > base.cycleGrowth + 8)
      failures.push(`${id}: DOM grew by ${run.cycleGrowth} nodes over ${CYCLES} switches (baseline ${base.cycleGrowth})`)
    if (run.heapGrowth > base.heapGrowth + 4 * 1024 * 1024)
      failures.push(
        `${id}: heap grew ${Math.round(run.heapGrowth / 1024)} KiB over ${CYCLES} switches (baseline ${Math.round(base.heapGrowth / 1024)} KiB)`,
      )
    if (run.p95 > base.p95 * 1.5 + 4)
      failures.push(`${id}: p95 frame ${run.p95} ms (baseline ${base.p95} ms)`)
    if (run.dropped > base.dropped + 4)
      failures.push(`${id}: ${run.dropped} frames over 25 ms (baseline ${base.dropped})`)
  }
  return failures
}

function printTable(results) {
  console.log("\nscenario          p95 ms  max ms  dropped  nodes before→max→after  cycle growth  heap growth")
  for (const [id, one] of Object.entries(results))
    console.log(
      `${id.padEnd(17)} ${String(one.p95).padStart(6)} ${String(one.max).padStart(7)} ${String(one.dropped).padStart(8)}  ${String(one.nodesBefore).padStart(6)}→${String(one.nodesMax).padStart(5)}→${String(one.nodesAfter).padEnd(6)} ${String(one.cycleGrowth).padStart(12)}  ${String(Math.round(one.heapGrowth / 1024)).padStart(8)} KiB`,
    )
}

async function main() {
  if (!existsSync(join(ROOT, "bench/motion.ts"))) throw new Error("run from app-next")
  build()
  const { server, port } = await serve()
  globalThis.__motionPort = port
  const chrome = await launchChrome()
  let cdp
  try {
    cdp = await openPage(chrome.page)
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false,
    })
    const results = {}
    for (const scenario of scenarios) {
      console.log(`measuring ${scenario.title}…`)
      results[scenario.id] = await runScenario(cdp, scenario)
    }
    const record = {
      object: "gots-motion-bench",
      version: 1,
      at: new Date().toISOString(),
      browser: chrome.browser,
      viewport: VIEWPORT,
      cycles: CYCLES,
      scenarios: results,
    }
    printTable(results)
    if (flag("json")) console.log(JSON.stringify(record, null, 2))
    if (flag("write-baseline")) {
      const target = baselinePath()
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`)
      console.log(`\nwrote ${target}`)
      return
    }
    if (flag("no-check")) return
    const target = baselinePath()
    if (!existsSync(target)) {
      console.log(`\nno baseline at ${target}: run \`pnpm bench:motion --write-baseline\``)
      process.exitCode = 2
      return
    }
    const failures = check(JSON.parse(readFileSync(target, "utf8")), results)
    if (failures.length) {
      console.error("\nmotion bench regressions:")
      for (const failure of failures) console.error(`- ${failure}`)
      process.exitCode = 1
    } else console.log("\nmotion bench: no regressions")
  } finally {
    cdp?.ws.close()
    chrome.child.kill()
    server.close()
    await sleep(250)
    rmSync(chrome.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

main().catch((error) => {
  console.error(`motion bench: ${error.message}`)
  process.exitCode = 1
})
