import os from "node:os"
import path from "node:path"
import { safeChildPath } from "../model/ids.ts"

export function defaultGotsHome(): string {
  const override = process.env.GOTS_HOME?.trim()
  if (override) return path.resolve(override)
  return path.join(os.homedir(), ".gots")
}

export function configPath(home: string): string {
  return path.join(home, "config.json")
}

export function keysPath(home: string): string {
  return path.join(home, "keys.json")
}

export function lockPath(home: string): string {
  return path.join(home, "service.lock")
}

export function profileDir(home: string, profileName: string): string {
  return safeChildPath(path.join(home, "profiles"), profileName)
}

export function chatsPath(home: string, profileName: string): string {
  return path.join(profileDir(home, profileName), "chats.json")
}

export function readsPath(home: string, profileName: string): string {
  return path.join(profileDir(home, profileName), "reads.json")
}

export function syncDir(home: string): string {
  return path.join(home, "sync")
}

export function syncGroupPath(home: string): string {
  return path.join(syncDir(home), "group.json")
}

export function syncMembersPath(home: string): string {
  return path.join(syncDir(home), "members.json")
}

export function syncDocPath(home: string, name: string): string {
  return path.join(syncDir(home), "docs", `${name}.json`)
}
