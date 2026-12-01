/**
 * A routine's settings, as one form: its name, the prompt it runs, where it delivers, which skills it
 * may use, and when it runs. The draft it opens with is the host's own record (`lib/routine-form.ts`
 * says how a stored job becomes one), and Save is quiet while the draft still says what the host said.
 *
 * The fields are the app's: a labelled pill for a name, a textarea for a prompt with the count the
 * host's 5,000 is drawn against, the settings rows the app draws a choice in, and the form foot every
 * pushed edit ends on. Nothing is written here yet — the form's submit has nothing to send — so a
 * refused save and the patch it makes are the step that teaches the form to write.
 */
import { useState } from "react"

import { PickGroup, PickRow } from "@/components/pick-row"
import {
  FormActions,
  FormFoot,
  Group,
  PickList,
  PickSurface,
  ValueRow,
  fieldAreaClass,
  fieldInputClass,
  fieldLabelClass,
  formColumnClass,
} from "@/components/settings-chrome"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { Profile } from "@/lib/db"
import type { CronJob, Skill } from "@/lib/hermes"
import { draftOf, type RoutineDraft } from "@/lib/routine-form"
import { useSkills } from "@/lib/skills"

/** The host's own bound on a routine's prompt, which the field's count is drawn against. */
const MAX_PROMPT = 5_000

/** The choice a routine delivers to its own bot's chat list, and the choice that delivers nowhere. */
const BOT_CHATS = "This bot's chats"
const NOWHERE = "Nowhere — deliver nothing"

type DeliverChoice = { id: string; label: string; detail: string }

/**
 * The two meanings a delivery can have, plus the stored target as a choice of its own where it is
 * neither. The bot's-chats choice carries the stored `gots…` ref when the job has one, so choosing it
 * again writes nothing back; a job storing no target at all keeps `""`, which is the same nothing.
 */
function deliverChoices(stored: string): DeliverChoice[] {
  const botChats = stored.startsWith("gots") ? stored : "gots"
  const nowhere = stored === "" ? "" : "local"
  const choices: DeliverChoice[] = [
    { id: botChats, label: BOT_CHATS, detail: "One row in this bot's chat list, for every run." },
    { id: nowhere, label: NOWHERE, detail: "The routine runs, and nothing is published anywhere." },
  ]
  if (!stored.startsWith("gots") && stored !== "" && stored !== "local") {
    choices.push({
      id: stored,
      label: stored,
      detail: "Where this routine delivers now, kept exactly as it is.",
    })
  }
  return choices
}

/** The skills a pick offers: the routine's own and the bot's, each named once. */
function skillsOffered(job: CronJob, known: Skill[]): Skill[] {
  const names = [...new Set([...job.skills, ...known.map((skill) => skill.name)])].sort()
  const described = new Map(known.map((skill) => [skill.name, skill]))
  return names.map((name) => described.get(name) ?? { name })
}

/** Whether the draft still says exactly what the job the form opened with says. */
function unchanged(draft: RoutineDraft, opened: RoutineDraft): boolean {
  const same = (one: string[], two: string[]) =>
    one.length === two.length && one.every((name) => two.includes(name))
  return (
    draft.name === opened.name &&
    draft.prompt === opened.prompt &&
    draft.schedule === opened.schedule &&
    draft.deliver === opened.deliver &&
    same(draft.skills, opened.skills)
  )
}

export function RoutineForm({
  profile,
  job,
  onLeave,
}: {
  profile: Profile
  job: CronJob
  /** The form's way out: back onto the list the routine stands in. */
  onLeave: () => void
}) {
  const opened = draftOf(job)
  const [draft, setDraft] = useState<RoutineDraft>(() => draftOf(job))
  const [picking, setPicking] = useState<"deliver" | "skills" | null>(null)
  // The bot's skills, read while the form is open: a save may offer one the routine doesn't hold yet,
  // and must never drop one it does.
  const skills = useSkills(profile, true)
  const known = skills.status === "ok" ? skills.skills : []
  const offered = skillsOffered(job, known)

  const set =
    <K extends keyof RoutineDraft>(key: K) =>
    (value: RoutineDraft[K]) =>
      setDraft((current) => ({ ...current, [key]: value }))

  const toggleSkill = (name: string) =>
    setDraft((current) => ({
      ...current,
      skills: current.skills.includes(name)
        ? current.skills.filter((held) => held !== name)
        : [...current.skills, name],
    }))

  const delivery = deliverChoices(opened.deliver)
  const deliverLabel =
    delivery.find((choice) => choice.id === draft.deliver)?.label ?? draft.deliver
  const skillsLabel = draft.skills.length ? draft.skills.join(", ") : "None"

  return (
    <form
      className={formColumnClass}
      data-routine-form
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="routine-name" className={fieldLabelClass}>
            Name
          </label>
          <Input
            id="routine-name"
            className={fieldInputClass}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Morning watch"
            value={draft.name}
            onChange={(event) => set("name")(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="routine-prompt" className={fieldLabelClass}>
            Prompt
          </label>
          <Textarea
            id="routine-prompt"
            rows={5}
            className={fieldAreaClass}
            autoCapitalize="off"
            spellCheck={false}
            placeholder="What the routine does, in the words the bot is told."
            value={draft.prompt}
            onChange={(event) => set("prompt")(event.target.value)}
          />
          <p data-prompt-count className="px-1 text-right text-xs text-muted-foreground">
            {draft.prompt.length.toLocaleString("en-US")} / {MAX_PROMPT.toLocaleString("en-US")}
          </p>
        </div>

        <Group>
          <ValueRow
            title="Deliver"
            purpose="Where a run's answer lands."
            value={deliverLabel}
            onClick={() => setPicking("deliver")}
            data-setting="routine-deliver"
          />
          <ValueRow
            title="Skills"
            purpose="The skills this routine may use."
            value={skillsLabel}
            onClick={() => setPicking("skills")}
            data-setting="routine-skills"
          />
        </Group>

        <div className="flex flex-col gap-2">
          <label htmlFor="routine-schedule" className={fieldLabelClass}>
            Schedule
          </label>
          <Input
            id="routine-schedule"
            className={fieldInputClass}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="every 30m"
            value={draft.schedule}
            onChange={(event) => set("schedule")(event.target.value)}
          />
          <p className="px-1 text-xs text-muted-foreground">
            The expression the bot's server runs, as the dashboard takes it — for example{" "}
            <span className="font-mono">every 30m</span> or{" "}
            <span className="font-mono">0 7 * * *</span>.
          </p>
        </div>
      </div>

      <FormFoot>
        <FormActions onCancel={onLeave} disabled={unchanged(draft, opened)} />
      </FormFoot>

      <PickSurface
        open={picking === "deliver"}
        onOpenChange={(open) => !open && setPicking(null)}
        title="Deliver"
      >
        <PickList
          label="Deliver"
          options={delivery}
          selected={draft.deliver}
          onPick={(id) => {
            set("deliver")(id)
            setPicking(null)
          }}
        />
      </PickSurface>

      <PickSurface
        open={picking === "skills"}
        onOpenChange={(open) => !open && setPicking(null)}
        title="Skills"
      >
        {offered.length ? (
          <div data-pick-list="Skills" className="flex min-h-0 flex-col overflow-y-auto">
            <PickGroup mode="toggle" surface="plate" label="Skills">
              {offered.map((skill) => (
                <PickRow
                  key={skill.name}
                  title={<span className="text-base break-all">{skill.name}</span>}
                  line={skill.description ?? undefined}
                  selected={draft.skills.includes(skill.name)}
                  onPick={() => toggleSkill(skill.name)}
                />
              ))}
            </PickGroup>
          </div>
        ) : (
          <p className="px-1 py-2 text-sm text-muted-foreground">
            This bot has no skills to offer.
          </p>
        )}
      </PickSurface>
    </form>
  )
}
