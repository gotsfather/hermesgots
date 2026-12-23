/**
 * Fetches the LiteRT runtime the Mac app's dictation loads: Google's prebuilt macOS arm64 dylibs, at
 * the version Android's Gradle pins (`android/app/build.gradle`), into `src-tauri/lib/`, where the
 * bundle's `macOS.frameworks` copies them into `Contents/Frameworks` and a debug build loads them in
 * place. The files are not committed (about 30 MB), so `desktop:dev` and `desktop:build` run this
 * first; a file already there with the pinned hash is left alone, and a download that hashes wrong
 * is deleted and fails the build rather than shipping.
 */
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"

export const LITERT_VERSION = "2.4.1"
const BASE = `https://storage.googleapis.com/litert/binaries/${LITERT_VERSION}/macos_arm64/`

/** Each file the bundle carries, by the sha256 of the copy Google serves at the pinned version. */
export const LITERT_FILES = {
  "libLiteRt.dylib": "ec90ef9bce0d1b469613d89b5f1553a0fde4cd01caf47ea137d387ac99300e91",
  "libLiteRtMetalAccelerator.dylib":
    "3b21e74f1f799908373b56b3fa2ea2caa13a99305c8c8a2e36175ad7f3e3a515",
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")

async function fetchOne(dir, name, hash) {
  const target = new URL(name, dir)
  if (existsSync(target) && sha256(readFileSync(target)) === hash) return false
  const response = await fetch(BASE + name)
  if (!response.ok) throw new Error(`${name}: ${response.status} from ${BASE}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  const got = sha256(bytes)
  if (got !== hash) throw new Error(`${name}: sha256 ${got}, expected ${hash}`)
  const part = new URL(`${name}.part`, dir)
  writeFileSync(part, bytes)
  renameSync(part, target)
  return true
}

async function main() {
  const dir = new URL("../src-tauri/lib/", import.meta.url)
  mkdirSync(dir, { recursive: true })
  for (const [name, hash] of Object.entries(LITERT_FILES)) {
    try {
      const fetched = await fetchOne(dir, name, hash)
      console.log(`${fetched ? "fetched" : "have"} ${name} (LiteRT ${LITERT_VERSION})`)
    } catch (error) {
      rmSync(new URL(`${name}.part`, dir), { force: true })
      console.error(error instanceof Error ? error.message : error)
      process.exit(1)
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main()
