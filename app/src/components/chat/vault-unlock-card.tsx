import { useEffect, useId, useState, type FormEvent } from "react"
import { KeyRoundIcon, LockIcon, LockOpenIcon, RotateCwIcon } from "lucide-react"
import { FLAT_CARD } from "@/components/chat/session-cards"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useAgentsSource } from "@/lib/agents"
import { usePluginFeature } from "@/lib/features"
import { getVaultSources, hostAnswered, unlockVault, type HermesConfig } from "@/lib/hermes"
import { tell } from "@/lib/tell"
import { lockedSources, type VaultSource } from "@/lib/vault-unlock"

/**
 * The card a `browser_vault` call draws when it left a password manager locked: Hermes asks for a
 * master password only through a surface's own masked prompt, and a Gots run has none, so the app
 * is that surface — the way Hermes's Desktop unlocks one from Settings (`plugin/vault.py`). The
 * card reads which managers are locked from the bot's host, never from the call's words, and holds
 * the form itself: the password is typed into the card's own masked field and sent on one request
 * to the bot's plugin. It is never a message, and it is let go of the moment the request is sent.
 * Not now puts the card away on this screen; the bot is told nothing, since no turn waits on it.
 */
export function VaultUnlockCard() {
  const server = useAgentsSource()?.server
  const offered = usePluginFeature(server, "vault_unlock")
  const [sources, setSources] = useState<VaultSource[]>()
  const [read, setRead] = useState(0)
  const [declined, setDeclined] = useState(false)

  useEffect(() => {
    if (!server || offered !== "yes") return
    let live = true
    getVaultSources(server)
      .then((rows) => live && setSources(rows))
      .catch(() => live && setSources([]))
    return () => {
      live = false
    }
  }, [server, offered, read])

  if (!server || offered === "unknown") return null
  const locked = sources ? lockedSources(sources) : []
  const done = sources !== undefined && locked.length === 0 && sources.some((s) => s.enabled)
  const asking = offered === "yes" && !declined && locked.length > 0
  return (
    <Card size="sm" className={FLAT_CARD} data-slot="vault-unlock-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          {done ? (
            <LockOpenIcon className="size-4" />
          ) : declined ? (
            <LockIcon className="size-4" />
          ) : (
            <KeyRoundIcon className="size-4" />
          )}
          {done ? "Password manager unlocked" : "Password manager locked"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-[15px]">
        {offered === "no" ? (
          <p>Update this bot's Gots plugin to unlock a password manager from here.</p>
        ) : sources === undefined ? (
          <Spinner />
        ) : done ? (
          <p>{unlockedLine(sources)}</p>
        ) : locked.length === 0 ? (
          <p>This bot has no password manager turned on.</p>
        ) : declined ? (
          <p>Left locked.</p>
        ) : null}
        {asking &&
          locked.map((source) => (
            <UnlockForm
              key={source.name}
              server={server}
              source={source}
              onDecline={() => setDeclined(true)}
              onUnlocked={() => setRead((n) => n + 1)}
            />
          ))}
      </CardContent>
    </Card>
  )
}

/** The managers that stand unlocked, said as one sentence: "Bitwarden is unlocked." */
function unlockedLine(sources: VaultSource[]) {
  const names = sources.filter((s) => s.enabled && s.unlocked).map((s) => s.displayName)
  if (names.length === 0) return "Your password manager is unlocked."
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
  return `${list} ${names.length === 1 ? "is" : "are"} unlocked.`
}

/** How the last try ended where it didn't unlock: the host's refusal, or no answer at all. */
type Outcome = { kind: "refused"; words: string } | { kind: "timeout" } | { kind: "away" }

function UnlockForm({
  server,
  source,
  onDecline,
  onUnlocked,
}: {
  server: HermesConfig
  source: VaultSource
  onDecline: () => void
  onUnlocked: () => void
}) {
  const id = useId()
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setOutcome(undefined)
    const typed = password
    setPassword("")
    try {
      await unlockVault(server, source.name, typed)
      tell.success(`${source.displayName} is unlocked`)
      onUnlocked()
    } catch (error) {
      // The host's own words (a wrong password, a CLI that isn't signed in), never the password.
      if (hostAnswered(error)) setOutcome({ kind: "refused", words: error.message })
      else if (error instanceof DOMException && error.name === "TimeoutError")
        setOutcome({ kind: "timeout" })
      else setOutcome({ kind: "away" })
    } finally {
      setBusy(false)
    }
  }

  // Nothing came back: the form gives way to what happened and a way to try again.
  if (outcome?.kind === "timeout" || outcome?.kind === "away")
    return (
      <div className="space-y-3">
        <p className="text-destructive">
          {outcome.kind === "timeout"
            ? `The unlock timed out before ${source.displayName} answered.`
            : "The bot's host didn't answer."}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" className="h-11" onClick={onDecline}>
            Not now
          </Button>
          <Button size="lg" className="h-11" onClick={() => setOutcome(undefined)}>
            <RotateCwIcon data-icon="inline-start" />
            Try again
          </Button>
        </div>
      </div>
    )

  return (
    <form className="space-y-3" onSubmit={(event) => void submit(event)}>
      <Field>
        <FieldLabel htmlFor={`${id}-master`}>{source.displayName} master password</FieldLabel>
        <Input
          id={`${id}-master`}
          type="password"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={password}
          disabled={busy}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>
      {outcome?.kind === "refused" && <p className="text-sm text-destructive">{outcome.words}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11"
          disabled={busy}
          onClick={onDecline}
        >
          Not now
        </Button>
        <Button type="submit" size="lg" className="h-11" disabled={!password || busy}>
          {busy && <Spinner data-icon="inline-start" />}
          Unlock
        </Button>
      </div>
    </form>
  )
}
