/**
 * The share site's address, read by the app (which builds links to it) and by the share page's
 * build (which names its preview pictures by it), from the one `VITE_SHARE_URL` both are given.
 * Import-free, so `vite.share.config.ts` can read it too.
 */
export const shareSite = (url?: string) =>
  (url || "https://share.hermesgots.dev").replace(/\/+$/, "")
