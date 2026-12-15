/**
 * The bot's Skills page, under its profile: every skill its profile holds, under its category, each
 * with a switch where the host can switch it and a sheet with its SKILL.md where the host can show
 * it. A skill that doesn't load says why in the host's words.
 */
import { SparklesIcon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { Banner, Retry } from "@/components/banner"
import { Presence } from "@/components/presence"
import { SettingsSection } from "@/components/profile-parts"
import { SearchField } from "@/components/search-field"
import { AskOnce, BottomSheet } from "@/components/sheets"
import { UseRow } from "@/components/use-row"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import type { HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import {
  listSkills,
  readSkill,
  removeSkill,
  setSkillEnabled,
  skillGroups,
  SKILL_FEATURES,
  type Skill,
  type SkillView,
} from "@/lib/skills-host"
import { tell } from "@/lib/tell"

/** Past this many skills the page offers a search. */
const SEARCH_FROM = 8

type Read =
  { state: "reading" } | { state: "failed"; said: string } | { state: "read"; skills: Skill[] }

export function SkillsPage({
  name,
  host,
  has,
}: {
  name: string
  host: HostConnection
  has: (feature: string) => boolean
}) {
  const [round, setRound] = useState(0)
  const [answer, setAnswer] = useState<{ round: number; read: Read }>()
  const read: Read = answer?.round === round ? answer.read : { state: "reading" }
  const [query, setQuery] = useState("")
  const [saving, setSaving] = useState<string>()
  const [open, setOpen] = useState<string>()

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])
    listSkills(host, signal).then(
      (skills) =>
        !controller.signal.aborted && setAnswer({ round, read: { state: "read", skills } }),
      (error: unknown) =>
        !controller.signal.aborted &&
        setAnswer({
          round,
          read: { state: "failed", said: words(error, `Couldn’t read ${name}’s skills.`) },
        }),
    )
    return () => controller.abort()
  }, [host, name, round])

  const skills = read.state === "read" ? read.skills : undefined
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const shown = (skills ?? []).filter(
      (s) => !q || s.name.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q),
    )
    return skillGroups(shown)
  }, [skills, query])

  const keep = (next: Skill[]) => setAnswer({ round, read: { state: "read", skills: next } })
  const toggle = async (skill: Skill, enabled: boolean) => {
    setSaving(skill.name)
    try {
      const now = await setSkillEnabled(host, skill.name, enabled)
      keep((skills ?? []).map((s) => (s.name === now.name ? { ...s, ...now } : s)))
    } catch (error) {
      tell.error(words(error, "Couldn’t switch that skill."))
    } finally {
      setSaving(undefined)
    }
  }

  if (read.state === "reading")
    return <p className="py-12 text-center text-muted-foreground">Reading {name}’s skills…</p>
  if (read.state === "failed")
    return (
      <Banner action={<Retry onRetry={async () => setRound((n) => n + 1)} />}>{read.said}</Banner>
    )
  if (!read.skills.length)
    return <p className="py-12 text-center text-muted-foreground">{name} has no skills yet.</p>

  const switches = has(SKILL_FEATURES.write)
  const opens = has(SKILL_FEATURES.view)
  return (
    <>
      {read.skills.length >= SEARCH_FROM && (
        <SearchField value={query} onChange={setQuery} label={`Search ${name}’s skills`} />
      )}
      {!groups.length && (
        <p className="py-8 text-center text-muted-foreground">No skill matches that.</p>
      )}
      {groups.map((group) => (
        <SettingsSection key={group.title} title={group.title}>
          {group.items.map((skill) => (
            <UseRow
              key={skill.name}
              icon={SparklesIcon}
              title={skill.name}
              sub={
                skill.loadError
                  ? `Doesn’t load: ${skill.loadError}`
                  : (skill.description ?? undefined)
              }
              failed={Boolean(skill.loadError)}
              checked={skill.enabled !== false}
              saving={saving === skill.name}
              onSwitch={
                switches && skill.switchable !== false ? (on) => void toggle(skill, on) : undefined
              }
              onOpen={opens ? () => setOpen(skill.name) : undefined}
            />
          ))}
        </SettingsSection>
      ))}
      <Presence>
        {open && (
          <SkillSheet
            host={host}
            skill={open}
            onClose={() => setOpen(undefined)}
            onRemove={
              has(SKILL_FEATURES.remove)
                ? async () => {
                    keep(await removeSkill(host, open))
                    setOpen(undefined)
                    tell(`Removed ${open}`)
                  }
                : undefined
            }
          />
        )}
      </Presence>
    </>
  )
}

function SkillSheet({
  host,
  skill,
  onClose,
  onRemove,
}: {
  host: HostConnection
  skill: string
  onClose: () => void
  onRemove?: () => Promise<void>
}) {
  const [view, setView] = useState<SkillView | null>()
  const [failed, setFailed] = useState<string>()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    readSkill(
      host,
      skill,
      AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)]),
    ).then(
      (one) => !controller.signal.aborted && setView(one),
      (error: unknown) =>
        !controller.signal.aborted && setFailed(words(error, "Couldn’t read that skill.")),
    )
    return () => controller.abort()
  }, [host, skill])
  return (
    <>
      <BottomSheet label={skill} onClose={onClose} className="max-h-[90dvh]">
        <div className="flex items-center gap-2 px-1">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{skill}</p>
            <p className="truncate text-xs text-muted-foreground">SKILL.md</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
          >
            <XIcon className="size-5" />
          </button>
        </div>
        <pre className="min-h-40 flex-1 overflow-auto rounded-2xl bg-muted p-3 font-mono text-sm whitespace-pre-wrap">
          {failed ?? view?.content ?? "Reading…"}
        </pre>
        {onRemove && (
          <div className="flex pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => setAsking(true)}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
            >
              Remove skill
            </button>
          </div>
        )}
      </BottomSheet>
      <Presence>
        {asking && onRemove && (
          <AskOnce
            title={`Remove ${skill}?`}
            body="It’s deleted from the bot’s host."
            yes="Remove"
            no="Keep it"
            danger
            onYes={async () => {
              setAsking(false)
              setBusy(true)
              try {
                await onRemove()
              } catch (error) {
                tell.error(words(error, "Couldn’t remove that skill."))
              } finally {
                setBusy(false)
              }
            }}
            onNo={() => setAsking(false)}
          />
        )}
      </Presence>
    </>
  )
}
