/**
 * Manual host linking: the host's address and API key, run through the same link flow as the
 * `gots://link` QR deep link.
 */
import { useState } from "react"

import { BottomSheet, SheetHead } from "@/components/sheets"
import { Input } from "@/components/ui/input"
import { linkHostFromEntry } from "@/lib/link-host-runtime"
import { tell } from "@/lib/tell"

export function LinkHostSheet({
  onClose,
  onLinked,
}: {
  onClose: () => void
  onLinked?: () => void
}) {
  const [url, setUrl] = useState("")
  const [key, setKey] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const can = url.trim() !== "" && key.trim() !== "" && !busy
  const submit = async () => {
    if (!can) return
    setBusy(true)
    setError(undefined)
    try {
      await linkHostFromEntry(url, key)
      tell("Host linked")
      onLinked?.()
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t link the host.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <BottomSheet label="Link a host" onClose={onClose}>
      <SheetHead title="Link a host" onClose={onClose} />
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Input
          aria-label="Host address"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={url}
          placeholder="https://hermes.example"
          onChange={(event) => setUrl(event.target.value)}
          className="h-11"
        />
        <Input
          aria-label="API key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={key}
          placeholder="API key"
          onChange={(event) => setKey(event.target.value)}
          className="h-11"
        />
        {error && (
          <p role="alert" className="m-0 text-sm text-destructive-ink">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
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
            {busy ? "Linking…" : "Link"}
          </button>
        </div>
      </form>
    </BottomSheet>
  )
}
