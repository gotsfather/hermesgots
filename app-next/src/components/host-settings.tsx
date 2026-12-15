/**
 * One of a bot's Hermes settings pages (General, Terminal, Delegation, Browser, Text-to-speech,
 * Speech-to-text, Vault), drawn from the host's own schema: the keys, their kinds and their choices
 * all arrive with the read, so a key Hermes adds later is a row without an app release. A switch
 * writes in place; a choice opens a sheet of the host's options; a value opens a sheet to type it,
 * with a reset to the host's default where the file holds one.
 */
import {
  CheckIcon,
  CircleDotIcon,
  HashIcon,
  ListIcon,
  ToggleRightIcon,
  TypeIcon,
  type LucideIcon,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { Banner, Retry } from "@/components/banner"
import { Presence } from "@/components/presence"
import { NOT_SET, SettingsRow, SettingsSection } from "@/components/profile-parts"
import { BottomSheet } from "@/components/sheets"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import {
  draftOf,
  draftValue,
  fieldLabel,
  generalGroups,
  generalRowValue,
  optionLabel,
  type GeneralControl,
  type GeneralField,
  type GeneralSettings,
} from "@/lib/general-settings"
import { CONFIG_TABS, readConfig, writeConfig, type ConfigTab } from "@/lib/host-config"
import type { HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import { effective, explicitly, rowOn } from "@/lib/settings-values"
import { tell } from "@/lib/tell"

/** What a key's restart flag says under its edit. */
const RESTART_NOTE = "Applies when its Hermes restarts."

const ICONS: Record<GeneralControl, LucideIcon> = {
  switch: ToggleRightIcon,
  pick: CircleDotIcon,
  number: HashIcon,
  list: ListIcon,
  text: TypeIcon,
}

type Read =
  | { state: "reading" }
  | { state: "failed"; said: string }
  | { state: "none" }
  | { state: "read"; block: GeneralSettings }

export function HostSettings({
  name,
  host,
  tab,
}: {
  name: string
  host: HostConnection
  tab: ConfigTab
}) {
  const title = CONFIG_TABS[tab].title
  const [round, setRound] = useState(0)
  // Each read is the round that asked it, so a read asked again draws as reading until it answers.
  const [answer, setAnswer] = useState<{ round: number; read: Read }>()
  const read: Read = answer?.round === round ? answer.read : { state: "reading" }
  const [saving, setSaving] = useState<string>()
  const [open, setOpen] = useState<GeneralField>()

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])
    readConfig(host, tab, signal)
      .then((block) => {
        if (!controller.signal.aborted)
          setAnswer({ round, read: block ? { state: "read", block } : { state: "none" } })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setAnswer({
            round,
            read: { state: "failed", said: words(error, `Couldn’t read ${name}’s settings.`) },
          })
      })
    return () => controller.abort()
  }, [host, tab, name, round])

  const write = useCallback(
    async (key: string, value: unknown) => {
      setSaving(key)
      try {
        const next = await writeConfig(host, tab, key, value)
        if (!next) throw new Error("The host answered without its settings.")
        setAnswer({ round, read: { state: "read", block: next } })
        return true
      } catch (error) {
        tell.error(words(error, "Couldn’t save that."))
        return false
      } finally {
        setSaving(undefined)
      }
    },
    [host, tab, round],
  )

  if (read.state === "reading")
    return (
      <p className="py-12 text-center text-muted-foreground">
        Reading {name}’s {title.toLowerCase()} settings…
      </p>
    )
  if (read.state === "failed")
    return (
      <Banner action={<Retry onRetry={async () => setRound((n) => n + 1)} />}>{read.said}</Banner>
    )
  if (read.state === "none")
    return (
      <p className="py-12 text-center text-muted-foreground">
        {name}’s host doesn’t keep {title.toLowerCase()} settings.
      </p>
    )

  const { block } = read
  const held = open ? block.fields.find((f) => f.key === open.key) : undefined
  return (
    <>
      {generalGroups(block.fields).map((group) => (
        <SettingsSection key={group.section || "page"} title={group.title}>
          {group.rows.map((field) => (
            <FieldRow
              key={field.key}
              block={block}
              field={field}
              saving={saving === field.key}
              onWrite={(value) => void write(field.key, value)}
              onOpen={() => setOpen(field)}
            />
          ))}
        </SettingsSection>
      ))}
      <Presence>
        {held?.kind === "pick" && (
          <PickSheet
            block={block}
            field={held}
            onClose={() => setOpen(undefined)}
            onPick={(value) => {
              setOpen(undefined)
              void write(held.key, value)
            }}
          />
        )}
        {held && held.kind !== "pick" && held.kind !== "switch" && (
          <EditSheet
            block={block}
            field={held}
            saving={saving === held.key}
            onClose={() => setOpen(undefined)}
            onSave={async (value) => {
              if (await write(held.key, value)) setOpen(undefined)
            }}
          />
        )}
      </Presence>
    </>
  )
}

function FieldRow({
  block,
  field,
  saving,
  onWrite,
  onOpen,
}: {
  block: GeneralSettings
  field: GeneralField
  saving: boolean
  onWrite: (value: unknown) => void
  onOpen: () => void
}) {
  const title = fieldLabel(field.key)
  if (field.kind === "switch")
    return (
      <SettingsRow
        icon={ICONS.switch}
        title={title}
        sub={field.note}
        checked={rowOn(block, field.key)}
        disabled={saving}
        onCheckedChange={(next) => onWrite(next)}
      />
    )
  return (
    <SettingsRow
      icon={ICONS[field.kind]}
      title={title}
      sub={field.note}
      value={generalRowValue(block, field) || NOT_SET}
      disabled={saving}
      onClick={onOpen}
    />
  )
}

function PickSheet({
  block,
  field,
  onClose,
  onPick,
}: {
  block: GeneralSettings
  field: GeneralField
  onClose: () => void
  onPick: (value: string | null) => void
}) {
  const title = fieldLabel(field.key)
  const now = String(effective(block, field.key) ?? "")
  const options = ["", ...(field.options ?? []).filter(Boolean)]
  return (
    <BottomSheet label={title} onClose={onClose} className="max-h-[85dvh]">
      <p className="px-2 pb-1 font-semibold">{title}</p>
      <div role="radiogroup" aria-label={title} className="flex flex-col overflow-y-auto">
        {options.map((option) => {
          const on = option === now || (!option && !explicitly(block, field.key) && !now)
          return (
            <button
              key={option || "default"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(option || null)}
              className="flex min-h-12 items-center gap-3 rounded-2xl px-3 text-left hover:bg-accent"
            >
              <span className="min-w-0 flex-1 truncate">
                {option ? optionLabel(option) : "Host default"}
              </span>
              {on && <CheckIcon className="size-5 text-(--hub-fg)" aria-hidden />}
            </button>
          )
        })}
      </div>
      {field.restart && <p className="px-2 text-sm text-muted-foreground">{RESTART_NOTE}</p>}
    </BottomSheet>
  )
}

function EditSheet({
  block,
  field,
  saving,
  onClose,
  onSave,
}: {
  block: GeneralSettings
  field: GeneralField
  saving: boolean
  onClose: () => void
  onSave: (value: unknown) => Promise<void>
}) {
  const title = fieldLabel(field.key)
  const start = draftOf(block, field)
  const [draft, setDraft] = useState(start)
  const [wrong, setWrong] = useState<string>()
  const fallback = block.defaults[field.key]
  const save = () => {
    const parsed = draftValue(field, draft)
    if (!parsed.ok) {
      setWrong("That isn’t a number.")
      return
    }
    void onSave(parsed.value)
  }
  return (
    <BottomSheet label={title} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <label className="flex flex-col gap-2 px-1">
          <span className="font-semibold">{title}</span>
          <input
            autoFocus
            value={draft}
            inputMode={field.kind === "number" ? "decimal" : undefined}
            placeholder={
              field.kind === "list"
                ? "Separate them with commas"
                : fallback == null
                  ? ""
                  : String(fallback)
            }
            aria-invalid={Boolean(wrong)}
            onChange={(event) => {
              setDraft(event.target.value)
              setWrong(undefined)
            }}
            className="h-12 rounded-2xl bg-muted px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        {(wrong || field.note || field.restart) && (
          <p
            role={wrong ? "alert" : undefined}
            className={
              wrong ? "px-1 text-sm text-destructive-ink" : "px-1 text-sm text-muted-foreground"
            }
          >
            {wrong ?? field.note ?? RESTART_NOTE}
          </p>
        )}
        <div className="flex items-center gap-2">
          {explicitly(block, field.key) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSave(null)}
              className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
            >
              Use default
            </button>
          )}
          <span className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full px-4 font-medium whitespace-nowrap hover:bg-accent"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || draft === start}
            className="h-11 rounded-full bg-(--hub) px-5 font-semibold whitespace-nowrap text-primary-foreground disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </form>
    </BottomSheet>
  )
}
