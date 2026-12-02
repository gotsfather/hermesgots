import { getStore } from "@netlify/blobs"
import type { Config } from "@netlify/functions"

import { sweepShares } from "../lib/share.ts"

/** Once a day: the shares whose lifetime has run out, and the daily counts nobody needs any more. */
export default async () => {
  await sweepShares(getStore({ name: "gots-shares", consistency: "strong" }), Date.now())
}

export const config: Config = { schedule: "@daily" }
