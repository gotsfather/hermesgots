import { Trash2Icon } from "lucide-react"

import type { ConversationEnding } from "@/components/chat/chat-menu"
import { stopMessage } from "@/lib/chat"
import { deleteConversation, type Conversation } from "@/lib/db"

/**
 * What ends a chat, as the bar's `…` offers it: one press asks, and the answer stops the turn, takes
 * the row off this device and lets the screen leave. Hermes keeps its own copy, which is what the
 * question says so a reader does not think the host's copy went with it.
 */
export function deleteChatEnding(chat: Conversation, onDeleted?: () => void): ConversationEnding {
  return {
    label: "Delete",
    icon: Trash2Icon,
    ask: "Delete this chat?",
    description: "It leaves this device. Hermes keeps its copy.",
    confirmLabel: "Delete",
    // A delete asks no Host for an event: the id a question opens under is nothing to it.
    write: async () => {
      stopMessage(chat.id)
      await deleteConversation(chat.id)
      onDeleted?.()
    },
  }
}
