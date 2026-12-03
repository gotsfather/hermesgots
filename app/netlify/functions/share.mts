import { getStore } from "@netlify/blobs"
import type { Context } from "@netlify/functions"

import { requireUser } from "../lib/identity.ts"
import { handleShare, shareStoreName } from "../lib/share.ts"

/**
 * Shared missions: a signed-in user uploads sealed bytes, anyone with the link reads them, and the
 * delete token the upload answered takes them away. The share page reaches the read through its own
 * site's proxy, so no cross-origin read is ever granted here.
 */
export default async (req: Request, context: Context) => {
  let caller: string | null = null
  if (req.method === "POST") {
    const user = await requireUser(req)
    if (user instanceof Response) return user
    caller = user.id
  }
  return handleShare(req, {
    store: getStore({ name: shareStoreName(context.deploy.published), consistency: "strong" }),
    caller,
    now: Date.now(),
  })
}
