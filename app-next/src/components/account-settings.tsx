/**
 * Settings › Account: the signed-in profile, sign-out and the orphaned-documents prompt, or one
 * sign-in button per provider the deploy has enabled. Sign-in lives here after setup; the setup
 * flow never asks for it.
 */
import { LogOutIcon, UserIcon } from "lucide-react"
import { useState } from "react"

import { GitHubMark, GoogleMark } from "@/components/brand-marks"
import { Presence } from "@/components/presence"
import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import { AskOnce } from "@/components/sheets"
import type { Provider } from "@/lib/account"
import {
  beginSignIn,
  forgetOrphanDocuments,
  signOutAccount,
  useAccountSession,
} from "@/lib/account-session"

const LABELS: Record<Provider, string> = {
  github: "Sign in with GitHub",
  google: "Sign in with Google",
}

function wordsOf(error: unknown, fallback: string): string {
  const words = error instanceof Error ? error.message.trim() : ""
  return words || fallback
}

export function AccountSettings() {
  const account = useAccountSession()
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string>()
  const [forgetting, setForgetting] = useState(false)
  const [forgotten, setForgotten] = useState(false)

  if (account.status === "loading" || account.status === "unavailable") return null

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setRefusal(undefined)
    try {
      await action()
    } catch (error) {
      setRefusal(wordsOf(error, "Something went wrong."))
    } finally {
      setBusy(false)
    }
  }

  const signIn = (provider: Provider) => {
    setRefusal(undefined)
    try {
      beginSignIn(provider)
    } catch (error) {
      setRefusal(wordsOf(error, "Couldn’t start sign-in."))
    }
  }

  if (account.status === "signed-out") {
    return (
      <>
        <SettingsSection title="">
          <div className="flex flex-col gap-3 p-4">
            {account.providers.map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => signIn(provider)}
                className="flex h-11 w-full items-center gap-2.5 rounded-full bg-(--hub) px-4 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {provider === "google" ? <GoogleMark /> : <GitHubMark />}
                {LABELS[provider]}
              </button>
            ))}
          </div>
        </SettingsSection>
        {refusal && (
          <p role="alert" className="px-1 text-sm text-destructive-ink">
            {refusal}
          </p>
        )}
      </>
    )
  }

  const name = account.user.name ?? ""
  const email = account.user.email ?? ""
  return (
    <>
      <SettingsSection title="Signed in">
        <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">
          {account.user.pictureUrl ? (
            <img
              src={account.user.pictureUrl}
              alt=""
              className="size-10 shrink-0 rounded-full object-cover ring-1 ring-border"
            />
          ) : (
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <UserIcon className="size-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{name || email}</p>
            {name && email && (
              <p className="truncate text-[13px] text-muted-foreground">{email}</p>
            )}
          </div>
        </div>
        <SettingsRow
          icon={LogOutIcon}
          title="Sign out"
          danger
          disabled={busy}
          onClick={() => void run(signOutAccount)}
        />
      </SettingsSection>
      {account.orphanedAt && !forgotten && (
        <section className="flex flex-col gap-2 rounded-[20px] bg-muted p-4 ring-1 ring-border">
          <p className="text-sm font-semibold">Documents from another sign-in</p>
          <p className="text-sm text-muted-foreground">
            This email is signed in two ways. Documents saved under the other sign-in{" "}
            {new Date(account.orphanedAt).toLocaleDateString("en", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}{" "}
            can’t be opened here — the key that seals them never left that device. Forgetting
            them deletes the server’s copy.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => setForgetting(true)}
            className="h-11 self-start rounded-full px-4 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            Forget them
          </button>
        </section>
      )}
      {refusal && (
        <p role="alert" className="px-1 text-sm text-destructive-ink">
          {refusal}
        </p>
      )}
      <Presence>
        {forgetting && (
          <AskOnce
            title="Forget those documents?"
            body="They're sealed with a key this account doesn't have, so nothing it can read is lost."
            yes="Forget"
            no="Cancel"
            onYes={() => {
              setForgetting(false)
              void run(async () => {
                await forgetOrphanDocuments()
                setForgotten(true)
              })
            }}
            onNo={() => setForgetting(false)}
          />
        )}
      </Presence>
    </>
  )
}
