/**
 * The one question that deletes a chat, drawn by both surfaces a chat's delete can be pressed on
 * (ADR 0196, G8): the bar's `…` where a chat offers it, and the Edit sheet where a routine's run
 * does — a run has no menu, so its sheet keeps the delete it always had.
 *
 * The words and the write are the component's, not a caller's: it stops the turn, takes the row
 * off this device and lets the screen leave. Hermes keeps its own copy of the session, which is
 * what the question says so a reader does not think the host's copy went with it.
 */
import { Trash2Icon } from "lucide-react"

import type { ConversationEnding } from "@/components/chat/chat-menu"
import { ConfirmDestructive } from "@/components/confirm-destructive"
import { stopMessage } from "@/lib/chat"
import { deleteConversation, type Conversation } from "@/lib/db"

/** A chat's ending, as a bar's `…` offers it and as its sheet asks it: one set of words, one write. */
export function deleteChatEnding(chat: Conversation, onDeleted?: () => void): ConversationEnding {
  return {
    label: "Delete",
    icon: Trash2Icon,
    ask: "Delete this chat?",
    description: "It's removed from this device. Hermes keeps its own copy of the session.",
    confirmLabel: "Delete",
    write: async () => {
      stopMessage(chat.id)
      await deleteConversation(chat.id)
      onDeleted?.()
    },
  }
}

export function ChatDeleteConfirm({
  chat,
  open,
  onOpenChange,
  onDeleted,
}: {
  /** The chat or run the question is about. */
  chat: Conversation
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where to go once the row is gone. */
  onDeleted?: () => void
}) {
  const ending = deleteChatEnding(chat, onDeleted)
  return (
    <ConfirmDestructive
      open={open}
      onOpenChange={onOpenChange}
      title={ending.ask}
      description={ending.description}
      confirmLabel={ending.confirmLabel}
      onConfirm={ending.write}
    />
  )
}
