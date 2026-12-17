import { CheckIcon, CopyIcon, SquareIcon, Volume2Icon } from "lucide-react"
import { createContext, useContext, useEffect, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { copyText, useCopied } from "@/lib/copied"
import { speakBlock, stopSpeaking, useSpeaking, type Speaker } from "@/lib/host-speak"
import { blockWords, carriesProse } from "@/lib/speak"

/**
 * The bot's host that a block's read-aloud symbol speaks through, where the screen has one to give:
 * a reply drawn in a chat of a bot that can be called, and nowhere else, so a thread with no host
 * behind it offers the words to copy alone rather than a symbol that could only fail.
 */
const Voice = createContext<Speaker | undefined>(undefined)

export function VoiceProvider({ host, children }: { host?: Speaker; children: ReactNode }) {
  return <Voice.Provider value={host}>{children}</Voice.Provider>
}

/**
 * The symbols a block of a reply ends on, drawn under the words they act on: Copy takes the block
 * as it is written, Markdown included; Read it aloud speaks it in the bot's own voice, and a second
 * press stops it.
 *
 * The pair is drawn small and muted on the reply's own edge, and each is given the 44px target a
 * phone needs through its own box rather than its mark. A block that is nothing but a fenced code
 * block has no prose to take: the fence carries its own copy of the source alone.
 */
export function BlockActions({ id, text }: { id: string; text: string }) {
  const host = useContext(Voice)
  const { copied, noteCopied } = useCopied()
  const speaking = useSpeaking(id)
  // A reply that leaves the thread — a chat left, another one opened — takes its sound with it.
  useEffect(() => () => stopSpeaking(id), [id])
  if (!carriesProse(text)) return null
  const target = "relative text-muted-foreground after:absolute after:-inset-1.5 after:content-['']"
  return (
    <div data-slot="reply-actions" className="ml-0.5 flex items-center gap-1 self-start">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={target}
        aria-label={copied ? "Copied" : "Copy this text"}
        onClick={() => void copyText(blockWords(text), noteCopied)}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
      {host ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={target}
          aria-label={speaking === "playing" ? "Stop speaking" : "Read it aloud"}
          aria-pressed={Boolean(speaking)}
          onClick={() => void speakBlock(id, host, text)}
        >
          {speaking === "waiting" ? (
            <Spinner />
          ) : speaking === "playing" ? (
            <SquareIcon className="fill-current" />
          ) : (
            <Volume2Icon />
          )}
        </Button>
      ) : null}
    </div>
  )
}
