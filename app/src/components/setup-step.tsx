/**
 * One step of the first run, drawn one way (ADR 0196): a band taken from the character's own art, one
 * headline, one support line, a card nested inside that states what the step does to you, the step's
 * own control, one full-width action, and the dots that say which step this is. A step brings its
 * words and its control; the band, the words' frame, the card and the action are this file's.
 *
 * The card's own `overflow-hidden` is what gives the band the card's top radius once the frame is a
 * card. `SetupWaiting` is the same frame with nothing to say yet, which is the gate's first paint.
 */
import type { ReactNode } from "react"

import { Refusal } from "@/components/banner"
import { Bot } from "@/components/bot"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { RefusalHold } from "@/lib/refusal"
import type { SetupCopy } from "@/lib/setup-copy"
import { cn } from "@/lib/utils"

/** What every step shares: the page the frame stands on, and the band drawn over it. */
function SetupShell({ character, children }: { character?: string; children: ReactNode }) {
  return (
    // A phone gets the frame edge to edge; from `md` up it is a card centred on the app's background,
    // sized to what it holds. `my-auto` centres it without clipping a card taller than the screen.
    <div className="flex h-dvh flex-col overflow-y-auto bg-background md:p-6">
      <div className="flex w-full flex-1 flex-col bg-background md:mx-auto md:my-auto md:max-w-md md:flex-none md:overflow-hidden md:rounded-3xl md:bg-card md:shadow-xl md:ring-1 md:ring-foreground/10">
        <div className="flex shrink-0 items-center justify-center bg-primary/5 pt-[max(3rem,env(safe-area-inset-top))] pb-10 md:pt-9 md:pb-8 dark:bg-primary/10">
          <Bot id={character} animate className="size-24" />
        </div>
        {children}
      </div>
    </div>
  )
}

export function SetupStep({
  step,
  of = 4,
  character,
  copy,
  cardBody,
  hold,
  action,
  children,
}: {
  /** Where this step is in the flow, 1-based, as the dots announce it. */
  step: number
  of?: number
  /** The character the band is drawn from: the active bot's, which is the reader's own. */
  character?: string
  /** The step's words, its consequence card included, so a step cannot be drawn without them. */
  copy: SetupCopy
  /** A consequence that is a list rather than a sentence — the leaderboard's sharing notes. */
  cardBody?: ReactNode
  /** A refusal the step holds, said above the headline rather than over its control. */
  hold?: RefusalHold
  action?: { label: string; icon?: ReactNode; disabled?: boolean; onClick: () => void }
  /** The step's own control, between the consequence card and the action. */
  children?: ReactNode
}) {
  return (
    <SetupShell character={character}>
      <div className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pb-8">
        {hold && <Refusal hold={hold} />}

        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{copy.title}</h1>
          <p className="mx-auto max-w-[42ch] text-sm text-pretty text-muted-foreground">
            {copy.support}
          </p>
        </div>

        <div
          data-slot="setup-card"
          className="rounded-2xl bg-muted p-4 text-left ring-1 ring-foreground/10"
        >
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {copy.card.eyebrow}
          </p>
          <p className="mt-1 text-base font-medium">{copy.card.title}</p>
          {/* A `div`, not a `p`: a step may put a list under the sentence — the leaderboard's notes. */}
          <div className="mt-1 text-sm text-muted-foreground">
            {copy.card.body}
            {cardBody}
          </div>
        </div>

        {children}

        {/* The action takes the foot of a phone's sheet, where a thumb reaches it, and the room above
            it is the pause the step asks for. On a desktop the card is sized to its words, so `mt-auto`
            has nothing to give away. */}
        <div className="mt-auto flex flex-col gap-3">
          {action && (
            <Button
              size="lg"
              className="h-11 w-full"
              disabled={action.disabled}
              onClick={action.onClick}
            >
              {action.icon}
              {action.label}
            </Button>
          )}
          <StepDots step={step} of={of} />
        </div>
      </div>
    </SetupShell>
  )
}

/** The gate's first paint: the frame, with a loader where the words go. */
export function SetupWaiting() {
  return (
    <SetupShell>
      <div className="flex flex-col items-center pt-10 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <Spinner className="size-6" />
      </div>
    </SetupShell>
  )
}

/** Where in the flow the reader is: the steps passed and the one they are on, in the app's colour. */
export function StepDots({ step, of }: { step: number; of: number }) {
  return (
    <ol className="flex justify-center gap-2" aria-label={`Step ${step} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <li
          key={i}
          className={cn(
            "h-1.5 w-6 rounded-full bg-muted transition-colors",
            i < step && "bg-primary",
          )}
        />
      ))}
    </ol>
  )
}
