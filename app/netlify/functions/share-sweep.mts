import { getStore } from "@netlify/blobs"
import type { Config } from "@netlify/functions"

import { SHARE_STORES, sweepShares } from "../lib/share.ts"

/** A schedule runs on the published deploy alone, so this one sweep keeps the candidate's store too. */
export default async () => {
  for (const name of SHARE_STORES)
    await sweepShares(getStore({ name, consistency: "strong" }), Date.now())
}

export const config: Config = { schedule: "@daily" }
