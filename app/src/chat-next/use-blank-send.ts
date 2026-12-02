/**
 * The send a chat with no record yet answers its composer with (ADR 0110): the first press makes the
 * chat of the bot's, and the chat's own screen sends the message — it is the thread that draws it,
 * and the row it draws is the one its files are named on (ADR 0111). Nothing is written before the
 * press, and a press that lands while the chat is being made makes no second one.
 *
 * The model pill's pick has no row to be written to yet, so it is held here and rides into the
 * record the first send makes. One hook for both surfaces that stand before a chat: chat-next's blank
 * one and the New chat screen, so the act is worded once.
 */
import { useRef, useState } from "react"
import { useNavigate } from "react-router"

import type { Attachment, ModelChoice, Profile } from "@/lib/db"
import { chosenOf, storedPick } from "@/lib/model-pick"
import { tell } from "@/lib/tell"
import { beginChat } from "@/lib/threads"
import { randomId } from "@/lib/utils"

export function useBlankSend(bot: Profile) {
  const navigate = useNavigate()
  const [modelPick, setModelPick] = useState<ModelChoice>()
  // A press that lands while the first chat is being made must not make a second one.
  const starting = useRef(false)
  const send = async (text: string, attachments: Attachment[] = []) => {
    if (starting.current) return
    starting.current = true
    try {
      const chat = await beginChat(bot.id, { modelChoice: chosenOf(modelPick) })
      // Handed over as the surface leaves: the chat's own screen takes the address and sends it.
      const handover =
        text.trim() || attachments.length
          ? { quiet: true, handover: { id: randomId(), text, attachments } }
          : { quiet: true }
      navigate(`/c/${chat.id}`, { replace: true, state: handover })
    } catch (error) {
      starting.current = false
      tell.error(error instanceof Error ? error.message : "Couldn't start the chat.")
      throw error
    }
  }
  return {
    send,
    modelPick,
    onChooseModel: (choice: ModelChoice | undefined) => setModelPick(storedPick(choice)),
  }
}
