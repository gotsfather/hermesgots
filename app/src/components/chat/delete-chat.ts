/**
 * What ends a chat, as the bar's `…` offers it and asks it: one press asks, and the answer stops the
 * turn, takes the row off this device and lets the screen leave (ADR 0196, G8).
 */
import { Trash2Icon } from "lucide-react"

import type { ConversationEnding } from "@/components/chat/chat-menu"
import { stopMessage } from "@/lib/chat"
import { deleteConversation, type Conversation } from "@/lib/db"

/**
 * What ends a chat, as the bar's `…` offers it: one press asks, and the answer stops the turn, takes
 * the row off this device and lets the screen leave. Hermes keeps its own copy of the session, which
 * is what the question says so a reader does not think the host's copy went with it.
 */
export function deleteChatEnding(chat: Conversation, onDeleted?: () => void): ConversationEnding {
  return {
    label: "Delete",
    icon: Trash2Icon,
    ask: "Delete this chat?",
    description: "It's removed from this device. Hermes keeps its own copy of the session.",
    confirmLabel: "Delete",
    // A delete asks no Host for an event: the id a question opens under is nothing to it.
    write: async () => {
      stopMessage(chat.id)
      await deleteConversation(chat.id)
      onDeleted?.()
    },
  }
}
