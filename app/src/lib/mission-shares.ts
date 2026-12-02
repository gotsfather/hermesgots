import { useLiveQuery } from "dexie-react-hooks"

import { callFunction, failure, functionUrl } from "@/lib/account"
import { db, type MissionShareRow } from "@/lib/db"
import { getResearch } from "@/lib/hermes"
import type { Mission } from "@/lib/research-model"
import { sealShare, toBase64Url } from "@/lib/share-crypto"
import { SHAREABLE, shareEnvelope, type ShareOptions } from "@/lib/share-format"

/** The lifetimes a link can be given, in days: the share store's own list. */
export const SHARE_DAYS = [1, 7, 14, 30] as const
export type ShareDays = (typeof SHARE_DAYS)[number]

const SHARE_SITE = (import.meta.env.VITE_SHARE_URL ?? "https://share.hermesgots.dev").replace(
  /\/+$/,
  "",
)

/** Whether a mission can be shared: delivered, and of a type the share page draws. */
export const canShare = (mission: Mission) =>
  mission.stage === "delivered" && SHAREABLE.includes(mission.type)

/**
 * Shares a delivered mission: reads the plugin's own answer for it afresh (so what is sealed is the
 * mission as the host holds it now, not what this screen last drew), cuts it to what the sharer
 * chose, seals it here, and stores only the sealed bytes. The key goes in the link and nowhere else.
 */
export async function shareMission(
  mission: Mission,
  options: ShareOptions,
  days: ShareDays,
): Promise<MissionShareRow> {
  const profile = await db.profiles.get(mission.profileId)
  if (!profile) throw new Error("The bot running this mission is gone.")
  const raw = await getResearch(profile, mission.id)
  if (!raw) throw new Error("This mission couldn't be read from its bot.")
  const { bytes, key } = await sealShare(shareEnvelope(raw, options))
  const response = await callFunction("POST", functionUrl("share", { days: String(days) }), {
    data: toBase64Url(bytes),
  })
  if (!response.ok) throw await failure(response)
  const answer = (await response.json()) as { id: string; deleteToken: string; expiresAt: number }
  const row: MissionShareRow = {
    id: answer.id,
    missionId: mission.id,
    profileId: mission.profileId,
    link: `${SHARE_SITE}/r/${answer.id}#${key}`,
    deleteToken: answer.deleteToken,
    createdAt: Date.now(),
    expiresAt: answer.expiresAt,
  }
  await db.missionShares.put(row)
  // A lapsed link's row has nothing left to do, and making a new one is the moment to say so.
  await db.missionShares.filter((kept) => kept.expiresAt <= row.createdAt).delete()
  return row
}

/** Takes a link down before it lapses. One the store no longer holds is gone already. */
export async function deleteShare(row: MissionShareRow) {
  const response = await callFunction(
    "POST",
    functionUrl("share", { route: "delete", id: row.id }),
    { deleteToken: row.deleteToken },
  )
  if (!response.ok && response.status !== 404) throw await failure(response)
  await db.missionShares.delete(row.id)
}

/** Takes down every link this device made to a mission, best effort, and forgets them all. */
export async function takeDownShares(missionId: string) {
  const rows = await db.missionShares.where("missionId").equals(missionId).toArray()
  await Promise.all(rows.map((row) => deleteShare(row).catch(() => undefined)))
  await db.missionShares.where("missionId").equals(missionId).delete()
}

/** This device's live links to one mission, newest first. A lapsed one is left out. */
export function useMissionShares(missionId: string) {
  return useLiveQuery(async () => {
    const now = Date.now()
    const rows = await db.missionShares.where("missionId").equals(missionId).toArray()
    return rows.filter((row) => row.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt)
  }, [missionId])
}
