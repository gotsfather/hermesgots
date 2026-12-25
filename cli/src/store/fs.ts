import { randomBytes } from "node:crypto"
import { chmod, mkdir, open, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

export class StorageCorruptionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "StorageCorruptionError"
  }
}

export class WriteQueue {
  #tails = new Map<string, Promise<void>>()

  async run<T>(filePath: string, task: () => Promise<T>): Promise<T> {
    const key = path.resolve(filePath)
    const prev = this.#tails.get(key) ?? Promise.resolve()
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const tail = prev.then(() => gate)
    this.#tails.set(key, tail)
    await prev
    try {
      return await task()
    } finally {
      release()
      if (this.#tails.get(key) === tail) {
        this.#tails.delete(key)
      }
    }
  }
}

export async function ensurePrivateDir(dirPath: string): Promise<void> {
  await mkdir(dirPath, { recursive: true, mode: 0o700 })
  await chmod(dirPath, 0o700)
}

export async function writeJsonAtomic(filePath: string, value: unknown): Promise<void> {
  const dir = path.dirname(filePath)
  await ensurePrivateDir(dir)
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`,
  )
  const encoded = `${JSON.stringify(value, null, 2)}\n`
  const handle = await open(tmpPath, "w", 0o600)
  try {
    await handle.writeFile(encoded, "utf8")
  } finally {
    await handle.close()
  }
  try {
    await rename(tmpPath, filePath)
    await chmod(filePath, 0o600)
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => {})
    throw err
  }
}

export async function readSchemaJson<T extends { schema: number }>(
  filePath: string,
  expectedSchema: number,
): Promise<T | null> {
  let raw: string
  try {
    raw = await readFile(filePath, "utf8")
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null
    throw err
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new StorageCorruptionError(`Corrupt JSON in ${filePath}`)
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new StorageCorruptionError(`Expected JSON object in ${filePath}`)
  }
  const schema = (parsed as { schema?: unknown }).schema
  if (schema !== expectedSchema) {
    throw new StorageCorruptionError(
      `Unsupported schema ${String(schema)} in ${filePath} (expected ${expectedSchema})`,
    )
  }
  return parsed as T
}

export async function deleteIfExists(filePath: string): Promise<void> {
  try {
    await unlink(filePath)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err
  }
}

export async function repairTrailingJsonl(filePath: string): Promise<void> {
  let raw: string
  try {
    raw = await readFile(filePath, "utf8")
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return
    throw err
  }
  if (!raw) return

  const lines = raw.split("\n")
  const hasTrailingNewline = raw.endsWith("\n")
  if (hasTrailingNewline) lines.pop()

  const validLines: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) {
      if (i < lines.length - 1) continue
      break
    }
    try {
      JSON.parse(line)
      validLines.push(line)
    } catch {
      if (i === lines.length - 1) {
        // Drop a half-written trailing line from an interrupted write.
        break
      }
      throw new StorageCorruptionError(`Corrupt JSONL line ${i + 1} in ${filePath}`)
    }
  }

  const repaired = validLines.length > 0 ? `${validLines.join("\n")}\n` : ""
  if (repaired !== raw) {
    await writeFile(filePath, repaired, { encoding: "utf8", mode: 0o600 })
  }
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM"
  }
}

async function tryTakeLock(lockFilePath: string): Promise<boolean> {
  try {
    const handle = await open(lockFilePath, "wx", 0o600)
    try {
      await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: Date.now() }), "utf8")
    } finally {
      await handle.close()
    }
    return true
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false
    throw err
  }
}

export async function acquireServiceLock(lockFilePath: string): Promise<() => Promise<void>> {
  await ensurePrivateDir(path.dirname(lockFilePath))
  for (let attempt = 0; attempt < 2; attempt++) {
    if (await tryTakeLock(lockFilePath)) {
      let released = false
      return async () => {
        if (released) return
        released = true
        await deleteIfExists(lockFilePath)
      }
    }
    let ownerPid: number | undefined
    try {
      const info = await stat(lockFilePath)
      if (!info.isFile()) break
      const parsed = JSON.parse(await readFile(lockFilePath, "utf8")) as { pid?: unknown }
      if (typeof parsed.pid === "number") ownerPid = parsed.pid
    } catch {
      // Unreadable or vanished lockfile; retry takeover once.
    }
    if (ownerPid !== undefined && isPidAlive(ownerPid)) {
      throw new Error(`Another gots service is already running (pid ${ownerPid})`)
    }
    await deleteIfExists(lockFilePath)
  }
  throw new Error(`Could not acquire service lock at ${lockFilePath}`)
}
