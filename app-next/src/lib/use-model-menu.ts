/**
 * A bot's model menu, as its host answers it (`chat-next/api`'s `readModels`), and models.dev's
 * catalog beside it, read again after a change: what the model chooser draws, wherever it opens.
 */
import { useEffect, useState } from "react"

import { readModels, type ModelMenu } from "@/chat-next/api"
import type { ModelChoice } from "@/lib/db"
import { loadCatalog, type Catalog } from "@/lib/model-catalog"
import type { HostConnection } from "@/lib/plugin-info"

/** The host's model menu and models.dev's catalog, read again after a change. */
export function useModelMenu(host: HostConnection | undefined, offered: boolean) {
  const [menu, setMenu] = useState<{ key: string; menu: ModelMenu | null }>()
  const [catalog, setCatalog] = useState<Catalog>()
  const [round, setRound] = useState({ n: 0, refresh: false })
  const server = host?.baseUrl
  const apiKey = host?.apiKey
  const key = `${server}\n${apiKey}`
  useEffect(() => {
    if (!offered || server === undefined || apiKey === undefined) return
    const controller = new AbortController()
    readModels({ server, key: apiKey }, { refresh: round.refresh, signal: controller.signal }).then(
      (answer) =>
        !controller.signal.aborted && setMenu({ key: `${server}\n${apiKey}`, menu: answer }),
      () => !controller.signal.aborted && setMenu({ key: `${server}\n${apiKey}`, menu: null }),
    )
    return () => controller.abort()
  }, [offered, server, apiKey, round])
  useEffect(() => {
    if (!offered) return
    let gone = false
    void loadCatalog().then((read) => !gone && setCatalog(read))
    return () => {
      gone = true
    }
  }, [offered])
  const shown = menu?.key === key ? menu.menu : undefined
  const own: ModelChoice | undefined =
    shown?.model && shown.provider ? { provider: shown.provider, model: shown.model } : undefined
  return {
    menu: shown,
    own,
    catalog,
    reread: () => setRound((r) => ({ n: r.n + 1, refresh: false })),
    refresh: () => setRound((r) => ({ n: r.n + 1, refresh: true })),
  }
}
