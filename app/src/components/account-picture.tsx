import { useEffect, useState, type ReactNode } from "react"

import { useAccountPicture } from "@/lib/account-picture"

/**
 * The account's face, drawn from the copy this device keeps (`lib/account-picture.ts`): it shows with
 * no network, and a changed address replaces the copy. What stands where there is none is the
 * caller's, since a row's plain figure is not the same measure as a card's.
 */
export function AccountPicture({
  accountId,
  src,
  className,
  fallback,
}: {
  /** The identity that signed in: the key the copy is filed under. */
  accountId?: string
  /** The address Identity names, or none where it couldn't be asked. */
  src?: string
  /** The image's own measure and shape, which belong to the surface drawing it. */
  className?: string
  /** What stands where there is no face: the plain figure a row's mark would be. */
  fallback?: ReactNode
}) {
  const picture = useAccountPicture(accountId, src)
  // A copy that won't draw — a blob the browser rejects, an address gone stale — is no face at all.
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [picture])
  if (!picture || failed) return <>{fallback ?? null}</>
  return <img src={picture} alt="" onError={() => setFailed(true)} className={className} />
}
