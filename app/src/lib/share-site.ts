/**
 * The share site's address, read by the app (which builds links to it) and by the share page's
 * build (which names its preview pictures by it), from the one `VITE_SHARE_URL` both are given.
 * Import-free, so `vite.share.config.ts` can read it too.
 */
export const shareSite = (url?: string) =>
  (url || "https://share.hermesgots.dev").replace(/\/+$/, "")

/** The share site's own candidate, the staging page the app's candidate links to. */
export const CANDIDATE_SHARE_SITE = "https://candidate--hermesgots-share.netlify.app"

/**
 * The share site a running app links to. The candidate and production run the same build, so the
 * app tells them apart by where it is served: the candidate's address is its `candidate--` alias.
 */
export function shareSiteFor(appUrl: string, url?: string, candidate?: string) {
  const host = URL.canParse(appUrl) ? new URL(appUrl).hostname : ""
  return host.startsWith("candidate--")
    ? shareSite(candidate || CANDIDATE_SHARE_SITE)
    : shareSite(url)
}
