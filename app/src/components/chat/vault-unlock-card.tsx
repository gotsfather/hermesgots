import { useEffect, useId, useState, type FormEvent } from "react"
import { KeyRoundIcon, LockOpenIcon } from "lucide-react"
import { FLAT_CARD } from "@/components/chat/session-cards"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { useAgentsSource } from "@/lib/agents"
import { usePluginFeature } from "@/lib/features"
import { getVaultSources, unlockVault, type HermesConfig } from "@/lib/hermes"
import { tell } from "@/lib/tell"
import { lockedSources, type VaultSource } from "@/lib/vault-unlock"

/**
 * The card a `browser_vault` call draws when it left a password manager locked: Hermes asks for a
 * master password only through a surface's own masked prompt, and a Gots run has none, so the app
 * is that surface — the way Hermes's Desktop unlocks one from Settings (`plugin/vault.py`). The
 * card reads which managers are locked from the bot's host, never from the call's words, and the
 * password is typed into this card's own field and sent on one request to the bot's plugin: it is
 * never a message, and it is let go of the moment the request settles.
 */
export function VaultUnlockCard() {
  const server = useAgentsSource()?.server
  const offered = usePluginFeature(server, "vault_unlock")
  const [sources, setSources] = useState<VaultSource[]>()
  const [read, setRead] = useState(0)
  const [opened, setOpened] = useState<VaultSource>()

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
  return (
    <Card size="sm" className={FLAT_CARD} data-slot="vault-unlock-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          {done ? <LockOpenIcon className="size-4" /> : <KeyRoundIcon className="size-4" />}
          {done ? "Password manager unlocked" : "Password manager locked"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-[15px]">
        {offered === "no" ? (
          <p>Update this bot's Gots plugin to unlock a password manager from here.</p>
        ) : sources === undefined ? (
          <Spinner />
        ) : done ? (
          <p>Ask the bot to try again.</p>
        ) : locked.length === 0 ? (
          <p>This bot has no password manager turned on.</p>
        ) : (
          locked.map((source) => (
            <Button
              key={source.name}
              variant="outline"
              size="lg"
              className="h-11"
              onClick={() => setOpened(source)}
            >
              <KeyRoundIcon className="size-4" data-icon="inline-start" />
              Unlock {source.displayName}
            </Button>
          ))
        )}
      </CardContent>
      {/* Keyed by the manager, so nothing typed outlives the sheet it was typed in. */}
      <UnlockSheet
        key={opened?.name ?? "closed"}
        server={server}
        source={opened}
        onClose={() => setOpened(undefined)}
        onUnlocked={() => {
          setOpened(undefined)
          setRead((n) => n + 1)
        }}
      />
    </Card>
  )
}

function UnlockSheet({
  server,
  source,
  onClose,
  onUnlocked,
}: {
  server: HermesConfig
  source?: VaultSource
  onClose: () => void
  onUnlocked: () => void
}) {
  const id = useId()
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!source || !password || busy) return
    setBusy(true)
    setRefusal(undefined)
    const typed = password
    setPassword("")
    try {
      await unlockVault(server, source.name, typed)
      tell.success(`${source.displayName} is unlocked`)
      onUnlocked()
    } catch (error) {
      // The host's own words: a wrong password, a CLI that isn't signed in. Never the password.
      setRefusal(error instanceof Error ? error.message : "The unlock failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popup open={source !== undefined} onOpenChange={(open) => !open && onClose()}>
      <PopupContent size="md">
        <PopupHeader>
          <PopupTitle>Unlock {source?.displayName}</PopupTitle>
        </PopupHeader>
        <form className="space-y-4 px-4 pb-4" onSubmit={(event) => void submit(event)}>
          <Field>
            <FieldLabel htmlFor={`${id}-master`}>Master password</FieldLabel>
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
          {refusal && <p className="text-sm text-destructive">{refusal}</p>}
          <Button type="submit" size="lg" className="h-11 w-full" disabled={!password || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Unlock
          </Button>
        </form>
      </PopupContent>
    </Popup>
  )
}
