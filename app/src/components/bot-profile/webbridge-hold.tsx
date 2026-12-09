/**
 * Who drives the user's own Chrome, at the head of a WebBridge bot's Browser tab: the bot, or the
 * user who took it over to sign in or answer a check. While the user holds it the host refuses the
 * bot's webbridge tools (`webbridge_held`), so the bot waits rather than act in a page under their
 * hands; giving it back lets the bot go on. Drawn only where the bot uses WebBridge and its host can
 * be asked (`webbridge_control`).
 */
import { useState } from "react"
import { HandIcon } from "lucide-react"

import { Refusal } from "@/components/banner"
import { BrowserModeIcon } from "@/components/bot-browser-page"
import { Group, rowClass, RowText } from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import type { HermesConfig } from "@/lib/hermes"
import { getWebBridgeHold, holdWebBridge, type WebBridgeHold } from "@/lib/hermes"
import { usePluginFeature } from "@/lib/features"
import { BROWSER_SESSIONS_MS, READ_TIMEOUT_MS } from "@/lib/freshness"
import { usePoll } from "@/lib/poll"
import { useRefusal } from "@/lib/use-refusal"
import { usesWebBridge } from "@/lib/webbridge"

export function WebBridgeHoldRow({ config, botId }: { config: HermesConfig; botId: string }) {
  const answers = usePluginFeature(config, "webbridge_control") === "yes"
  const [held, setHeld] = useState<WebBridgeHold | null>(null)
  const [moving, setMoving] = useState(false)
  const refusal = useRefusal("your Chrome")

  // Read with the list beside it: a turn on another device can hand the browser back.
  usePoll(
    (signal) => {
      void getWebBridgeHold(config, AbortSignal.any([signal, AbortSignal.timeout(READ_TIMEOUT_MS)]))
        .then(setHeld)
        .catch(() => {})
    },
    BROWSER_SESSIONS_MS,
    [botId, answers],
    { active: answers },
  )

  if (!answers || !held || !usesWebBridge(held.mode)) return null
  const yours = held.control === "human"

  const move = async () => {
    setMoving(true)
    let next: WebBridgeHold | undefined
    const moved = await refusal.write(yours ? "give it back" : "take it over", async () => {
      next = await holdWebBridge(
        config,
        yours ? "bot" : "human",
        AbortSignal.timeout(READ_TIMEOUT_MS),
      )
    })
    setMoving(false)
    if (!moved || !next) return
    // The row's own line says who holds it now, so nothing is said in passing as well.
    setHeld(next)
  }

  return (
    <>
      <Refusal hold={refusal} />
      <Group>
        <div className={rowClass} data-webbridge-hold={held.control}>
          {yours ? (
            <HandIcon aria-hidden className="size-5 text-primary" />
          ) : (
            <BrowserModeIcon mode="webbridge" className="size-5 text-muted-foreground" />
          )}
          <RowText
            title="Your Chrome"
            subtitle={yours ? "You have control" : "The bot has control"}
          />
          <Button
            variant={yours ? "default" : "secondary"}
            className="h-11 shrink-0 rounded-full px-5"
            disabled={moving}
            data-webbridge-hold-press
            onClick={() => void move()}
          >
            {yours ? "Give back" : "Take over"}
          </Button>
        </div>
      </Group>
    </>
  )
}
