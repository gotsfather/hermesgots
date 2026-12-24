/**
 * A listing's picture as an address an `<img>` can draw. The host fetches the real ones, so a page
 * gives `MarketPictures` its way of asking; Storybook's listings carry their own address.
 */
import { createContext, useContext, useEffect, useState } from "react"

import type { MarketItem } from "./market-item"

/** Answers a picture's address, or nothing for one the host couldn't get. */
export type PictureOf = (id: string, cover: boolean) => Promise<string | undefined>

export const MarketPictures = createContext<PictureOf | undefined>(undefined)

export function usePicture(item: MarketItem, cover = false): string | undefined {
  const read = useContext(MarketPictures)
  const [got, setGot] = useState<{ key: string; src?: string }>()
  const given = cover ? item.cover : item.picture
  const own = typeof given === "string" ? given : undefined
  // A brand's mark is drawn in place of a picture, so none is asked for.
  const wanted = own === undefined && given === true && (cover || !item.mark)
  const key = `${item.id}\n${cover}`
  useEffect(() => {
    if (!read || !wanted) return
    let gone = false
    void read(item.id, cover).then((src) => {
      if (!gone) setGot({ key, src })
    })
    return () => {
      gone = true
    }
  }, [read, wanted, item.id, cover, key])
  return own ?? (got?.key === key ? got.src : undefined)
}
