//   node --test '.github/scripts/**/*.test.mjs'      (from the repository root)
import { readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"

const WORKFLOW_DIRECTORY = fileURLToPath(new URL("../workflows/", import.meta.url))

/** Every workflow file — each `*.yml` and `*.yaml` in it, sorted so a failure names them in one order. */
export function workflowFiles(directory = WORKFLOW_DIRECTORY) {
  return readdirSync(directory)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => join(directory, name))
}

/**
 * A file's text with its whole-line comments taken out — a line that starts with `#` — so what the
 * tests below read is what a runner would. A trailing ` #` is left in place, since inside a `run: |`
 * block it can be part of a quoted string; the cost is that a trailing comment mentioning the token is
 * flagged, and a false positive is the safe direction for a guard that otherwise fails open.
 */
export function codeOf(text) {
  return text.replace(/^\s*#.*$/gm, "")
}

export function workflows(directory = WORKFLOW_DIRECTORY) {
  return workflowFiles(directory).map((path) => ({
    name: basename(path),
    code: codeOf(readFileSync(path, "utf8")),
  }))
}

/** The lines that set `ANDROID_VERSION_CODE`: only `.github/scripts/build-code.mjs` may. */
export function strayCodeLines(text) {
  return codeOf(text)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /ANDROID_VERSION_CODE\s*[=:]/.test(line))
}

export function strayCodeIn(directory = WORKFLOW_DIRECTORY) {
  return workflowFiles(directory).flatMap((path) =>
    strayCodeLines(readFileSync(path, "utf8")).map((line) => `${basename(path)}: ${line}`),
  )
}
