/**
 * The bot's ntfy page, from Advanced settings: where its host publishes the news ntfy carries. The
 * topic is Gots's own; the server and the token are Hermes's `NTFY_SERVER_URL` and `NTFY_TOKEN`, so
 * the two groups are captioned by who keeps them. Which phones hear it is each phone's own choice, in
 * Settings › Notifications. The token never comes back to the app; the page only says it's set.
 */
import { GlobeIcon, HashIcon, KeyRoundIcon, XIcon } from "lucide-react"
import { useState } from "react"

import { Presence } from "@/components/presence"
import { NOT_SET, SettingsRow, SettingsSection } from "@/components/profile-parts"
import { AskOnce, BottomSheet } from "@/components/sheets"
import { Input } from "@/components/ui/input"
import type { Profile } from "@/lib/db"
import { words } from "@/lib/profile-words"
import { clearNtfyTarget, saveNtfyField, useNtfyTarget, type NtfyField } from "@/lib/push"
import {
  mintTopic,
  NTFY_DEFAULT_SERVER,
  ntfyServer,
  ntfyTokenOk,
  ntfyTopicOk,
  type NtfyState,
} from "@/lib/push-transport"
import { tell } from "@/lib/tell"

const FIELDS: Record<NtfyField, { title: string; icon: typeof GlobeIcon }> = {
  topic: { title: "Topic", icon: HashIcon },
  server: { title: "Server", icon: GlobeIcon },
  token: { title: "Access token", icon: KeyRoundIcon },
}

const FIELD_OK: Record<NtfyField, (value: string) => boolean> = {
  server: (value) => Boolean(ntfyServer(value)),
  topic: ntfyTopicOk,
  token: ntfyTokenOk,
}

function valueOf(state: NtfyState, field: NtfyField) {
  if (field === "token") return state.token_set ? "Set" : NOT_SET
  if (field === "server") return state.server ?? NTFY_DEFAULT_SERVER
  return state.topic || NOT_SET
}

export function NtfyPage({ name, profile }: { name: string; profile: Profile }) {
  const state = useNtfyTarget(profile)
  const [editing, setEditing] = useState<NtfyField>()
  const [removing, setRemoving] = useState(false)

  if (state === undefined)
    return <p className="py-12 text-center text-muted-foreground">Reading {name}’s ntfy…</p>
  if (state === null)
    return <p className="py-12 text-center text-muted-foreground">{name}’s host didn’t answer.</p>
  const row = (field: NtfyField) => (
    <SettingsRow
      key={field}
      icon={FIELDS[field].icon}
      title={FIELDS[field].title}
      value={valueOf(state, field)}
      onClick={() => setEditing(field)}
    />
  )
  return (
    <>
      <SettingsSection title="Gots">{row("topic")}</SettingsSection>
      <SettingsSection title="Hermes">
        {row("server")}
        {row("token")}
      </SettingsSection>
      <p className="px-4 text-sm text-muted-foreground">
        Each phone chooses ntfy in Settings › Notifications.
      </p>
      {state.topic && (
        <div className="flex px-1">
          <button
            type="button"
            onClick={() => setRemoving(true)}
            className="h-11 rounded-full px-4 font-medium whitespace-nowrap text-destructive-ink hover:bg-destructive/10"
          >
            Remove ntfy
          </button>
        </div>
      )}
      <Presence>
        {editing && (
          <FieldSheet
            key={editing}
            field={editing}
            state={state}
            onClose={() => setEditing(undefined)}
            onSave={async (value) => {
              await saveNtfyField(profile, editing, value)
              setEditing(undefined)
            }}
          />
        )}
        {removing && (
          <AskOnce
            title="Remove ntfy?"
            body={`${name} stops publishing to ntfy on every phone.`}
            yes="Remove"
            no="Keep it"
            onYes={async () => {
              setRemoving(false)
              try {
                await clearNtfyTarget(profile)
              } catch (error) {
                tell.error(words(error, "Couldn’t remove ntfy."))
              }
            }}
            onNo={() => setRemoving(false)}
          />
        )}
      </Presence>
    </>
  )
}

/**
 * One value's edit. A topic not set yet starts from one nobody can guess, and the server from
 * Hermes's default; a token is never shown, so its field starts empty and only a new one is sent.
 */
function FieldSheet({
  field,
  state,
  onClose,
  onSave,
}: {
  field: NtfyField
  state: NtfyState
  onClose: () => void
  onSave: (value: string) => Promise<void>
}) {
  const [fresh] = useState(() =>
    mintTopic((count) => crypto.getRandomValues(new Uint8Array(count))),
  )
  const start =
    field === "server"
      ? (state.server ?? NTFY_DEFAULT_SERVER)
      : field === "topic"
        ? state.topic || fresh
        : ""
  const held =
    field === "token" ? state.token_set : field === "server" ? state.server_set : !!state.topic
  const [draft, setDraft] = useState(start)
  const [busy, setBusy] = useState(false)
  // A value the host doesn't hold yet is worth saving as it stands: the default is a suggestion.
  const can = (held ? draft !== start : true) && FIELD_OK[field](draft.trim()) && !busy
  const save = async (value: string) => {
    setBusy(true)
    try {
      await onSave(value)
    } catch (error) {
      tell.error(words(error, "Couldn’t save that."))
      setBusy(false)
    }
  }
  const title = FIELDS[field].title
  return (
    <BottomSheet label={title} onClose={onClose}>
      <div className="flex items-center gap-2 px-1">
        <p className="min-w-0 flex-1 truncate font-semibold">{title}</p>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-accent"
        >
          <XIcon className="size-5" />
        </button>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (can) void save(draft)
        }}
      >
        <Input
          aria-label={title}
          type={field === "token" ? "password" : field === "server" ? "url" : "text"}
          autoComplete="off"
          value={draft}
          placeholder={field === "token" ? "tk_… or user:pass" : undefined}
          onChange={(event) => setDraft(event.target.value)}
          className="h-11"
        />
        {field === "topic" && (
          <p className="px-1 text-sm text-muted-foreground">
            Anyone who knows the topic can read it, so keep it hard to guess.
          </p>
        )}
        <div className="flex items-center gap-2">
          {field === "server" && state.server_set && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void save("")}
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
            disabled={!can}
            className="h-11 rounded-full bg-primary px-5 font-medium whitespace-nowrap text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </BottomSheet>
  )
}
