import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import {
  CheckIcon,
  ChevronLeftIcon,
  CopyIcon,
  FileDownIcon,
  FingerprintIcon,
  LockIcon,
  ServerIcon,
  ShareIcon,
  type LucideIcon,
} from "lucide-react"
import { tell } from "@/lib/tell"
import { readClipboard } from "@/lib/clipboard"

import { BotCoin } from "@/components/bot-coin"
import { LinkHostSheet } from "@/components/link-host-sheet"
import { Responsive } from "@/components/responsive"
import {
  BoardArt,
  HelloArt,
  LinkArt,
  MeetArt,
  RestoreArt,
  VaultArt,
} from "@/components/setup/setup-art"
import { Presence } from "@/components/presence"
import { BottomSheet } from "@/components/sheets"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { signIn, type Account, type Provider } from "@/lib/account"
import { boardNeedsSend, joinCommunity, leaveCommunity, useCommunity } from "@/lib/community"
import { db, updateProfile, writeSetting, type Profile } from "@/lib/db"
import { READY_FACES, faceOf, readyFace, sameFace, type Face } from "@/lib/face"
import { renameBot, useHostAnswers, hostLabel } from "@/lib/bots"
import { isNative } from "@/lib/platform"
import { linkCodes } from "@/lib/link-codes"
import { linkCommands, mintLinkCode } from "@/lib/registry"
import {
  refreshBots,
  setUpSync,
  syncNow,
  syncState,
  unlockSyncWithPasskey,
  unlockSyncWithRecoveryCode,
  useSyncState,
  type PendingSetup,
} from "@/lib/sync"
import { legacySetupStep, type Step } from "@/lib/setup-step"
import { normalizeRecoveryCode, supportsPasskeys } from "@/lib/vault"

/**
 * First run, as the design canvas's onboarding board lays it out: sign in, lock the vault, save the
 * recovery code, choose the leaderboard, link a host and make the first bot yours. A returning
 * person unlocks instead and watches their bots come back. Each step is an art band (on top on a
 * phone, to the right on wider screens), a heading, one control and one green button.
 */

const NEW: Step[] = ["welcome", "sync", "code", "check", "board", "link", "found", "meet"]
const BACK: Step[] = ["welcome", "unlock", "restore"]

/** While linking, the registry is read this often, so a bot shows up moments after it links. */
const POLL_MS = 3000

function firstName(account: Account) {
  if (account.status !== "signed-in") return ""
  const { name, email } = account.user as { name?: string; email?: string }
  return (name?.trim().split(/\s+/)[0] || email?.split("@")[0] || "").trim()
}

const GOOGLE = (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
    <path
      fill="#FFC107"
      d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"
    />
    <path
      fill="#FF3D00"
      d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"
    />
    <path
      fill="#4CAF50"
      d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"
    />
    <path
      fill="#1976D2"
      d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"
    />
  </svg>
)

const GITHUB = (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 16 16" fill="currentColor">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
)

const SPINNER = <Spinner className="size-[18px]" />

/** The art band's tint for each step, from the theme's band tokens. */
function band(step: Step) {
  if (step === "board") return "var(--band-board)"
  if (step === "link") return "var(--band-link)"
  if (step === "welcome" || step === "found" || step === "restore") return "var(--band-hello)"
  return "var(--band-vault)"
}

/** The face step tints with the bot's own hue, part of the bots' fixed character palette. */
const faceBand = (hue: number): [string, string] => [
  `oklch(0.96 0.03 ${hue})`,
  `oklch(0.24 0.03 ${hue})`,
]

function bandHeight(step: Step) {
  if (step === "welcome") return 420
  if (step === "restore" || step === "unlock" || step === "link" || step === "meet") return 260
  return 300
}

const rowGroup = "flex flex-col overflow-hidden rounded-[20px] bg-muted"
const rowLine = "border-t border-border first:border-t-0"
const primary =
  "flex h-[52px] items-center justify-center gap-2 rounded-full bg-primary px-6 text-base font-semibold whitespace-nowrap text-primary-foreground transition-opacity disabled:bg-muted disabled:text-muted-foreground"
const quiet =
  "h-11 rounded-full px-6 text-[15px] font-semibold whitespace-nowrap text-foreground/80 hover:bg-muted"
const link = "h-11 self-start text-sm font-semibold whitespace-nowrap text-success-ink"

interface BotView {
  id: string
  name: string
  face: Face
  host: string
  answer: boolean | undefined
}

export function Setup() {
  const sync = useSyncState()
  const profiles = useLiveQuery(() => db.profiles.toArray(), [])
  const bots = useMemo(
    () => (profiles ?? []).filter((p) => !p.disabled).sort((a, b) => a.createdAt - b.createdAt),
    [profiles],
  )
  const answers = useHostAnswers(bots)
  const views: BotView[] = bots.map((p) => ({
    id: p.id,
    name: p.name,
    face: faceOf(p.face, p.id),
    host: hostLabel(p.baseUrl),
    answer: answers[p.id],
  }))

  // Until a button picks the next step, setup stands where this device's state puts it, so a
  // sign-in that lands without a reload (Android) moves on from welcome by itself.
  const [chosen, setStep] = useState<Step>()
  const step = chosen ?? legacySetupStep(sync, bots.length)

  // Unlock and restore are a returning person's; every other step after welcome is a new one's.
  const flow = BACK.includes(step) ? BACK : NEW
  const idx = flow.indexOf(step)

  const [pending, setPending] = useState<PendingSetup>()
  const [saved, setSaved] = useState(false)
  const [passkey, setPasskey] = useState(false)
  const [checkVal, setCheckVal] = useState("")
  const [boardOn, setBoardOn] = useState(true)
  const [busy, setBusy] = useState(false)
  const [codeVal, setCodeVal] = useState("")
  const [wrong, setWrong] = useState(false)
  const [lost, setLost] = useState(false)
  const [restored, setRestored] = useState(false)
  const [restoreError, setRestoreError] = useState<string>()
  const [coin, setCoin] = useState<number>()
  const [nameDraft, setNameDraft] = useState<string>()
  const [renameError, setRenameError] = useState<string>()
  const { me, read, setMe } = useCommunity(step === "board")
  const native = isNative()
  const closeLost = () => setLost(false)

  const first = bots[0] as Profile | undefined
  const firstView = views[0]
  const pickFace = coin === undefined ? firstView?.face : readyFace(coin)
  const botName = nameDraft ?? first?.name ?? "Hermes"

  const finish = async () => {
    await writeSetting("setupDone", true)
  }
  const go = (next: Step) => setStep(next)
  const next = () => {
    const after = flow[idx + 1]
    if (!after) void finish()
    else go(after)
  }

  // The recovery code is minted when the vault step is passed, and nothing is written until the check.
  const turnOnSync = async () => {
    setBusy(true)
    try {
      setPending(pending ?? (await setUpSync()))
      go("code")
    } catch (error) {
      tell.error(error instanceof Error ? error.message : "Couldn’t turn on sync.")
    } finally {
      setBusy(false)
    }
  }

  const code = pending?.recoveryCode ?? ""
  const checkOk =
    code.length > 0 && normalizeRecoveryCode(checkVal) === normalizeRecoveryCode(code).slice(-5)

  const confirmVault = async () => {
    if (!pending) return
    setBusy(true)
    try {
      await pending.confirm()
      void syncNow()
      go("board")
    } catch (error) {
      tell.error(error instanceof Error ? error.message : "Couldn’t save your vault.")
    } finally {
      setBusy(false)
    }
  }

  const saveBoard = async () => {
    setBusy(true)
    try {
      if (boardNeedsSend(boardOn, me, read)) {
        setMe(boardOn ? await joinCommunity() : await leaveCommunity())
      }
      next()
    } catch (error) {
      tell.error(error instanceof Error ? error.message : "Couldn’t change the leaderboard.")
    } finally {
      setBusy(false)
    }
  }

  const unlock = async (withPasskey: boolean) => {
    setBusy(true)
    try {
      if (withPasskey) await unlockSyncWithPasskey()
      else await unlockSyncWithRecoveryCode(codeVal)
      setWrong(false)
      setLost(false)
      go("restore")
      await bringBack()
    } catch (error) {
      if (withPasskey)
        tell.error(error instanceof Error ? error.message : "That passkey didn’t work.")
      else setWrong(true)
    } finally {
      setBusy(false)
    }
  }

  // A read that failed leaves the person on restore with the reason, never in a new person's link step.
  const bringBack = async () => {
    setRestoreError(undefined)
    await syncNow()
    const error = syncState().error
    if (error) setRestoreError(error)
    else setRestored(true)
  }
  const retryRestore = async () => {
    setBusy(true)
    try {
      await bringBack()
    } finally {
      setBusy(false)
    }
  }

  const keepFace = async () => {
    if (!first) return next()
    setBusy(true)
    setRenameError(undefined)
    try {
      if (pickFace && !(first.face && sameFace(faceOf(first.face, first.id), pickFace))) {
        await updateProfile(first.id, { face: pickFace })
      }
      const name = nameDraft?.trim()
      if (name && name !== first.name) await renameBot(first, name)
      void syncNow()
      next()
    } catch (error) {
      setRenameError(error instanceof Error ? error.message : "Couldn’t rename it.")
    } finally {
      setBusy(false)
    }
  }

  const name = firstName(sync.account)
  const hosts = [...new Set(views.map((v) => v.host))]
  const ready = views.filter((v) => v.answer !== false).length
  const copy: Record<Step, { h: string; s: string }> = {
    welcome: {
      h: "All your bots. One app.",
      s: "Talk to your Hermes bots and see what they’re up to",
    },
    sync: {
      h: name ? `Hi ${name}. Lock your vault.` : "Lock your vault.",
      s: "Your bots and their keys are sealed here first. Only you hold the key.",
    },
    code: {
      h: "Save your recovery code",
      s: "It’s the only way in on a new device. Nobody can reset it.",
    },
    check: { h: "Quick check", s: "Type the last 5 characters of your code" },
    board: { h: "Leaderboard", s: "Counts only. Never what you write." },
    link: { h: "Bring in your first bot", s: "Run this where Hermes runs" },
    found: {
      h: `${firstView?.name ?? "Hermes"} is here`,
      s: `${views.length} ${views.length === 1 ? "bot" : "bots"} joined from ${hosts.join(" and ")}`,
    },
    meet: { h: "Make it yours", s: "Pick a face and a name. Change them any time." },
    unlock: {
      h: name ? `Welcome back, ${name}` : "Welcome back",
      s: native
        ? "Enter your recovery code to bring your bots back"
        : "Unlock this device to bring your bots back",
    },
    restore: restored
      ? { h: "Your bots are back", s: `${ready} ${ready === 1 ? "bot is" : "bots are"} ready` }
      : restoreError
        ? { h: "Couldn’t bring your bots back", s: restoreError }
        : { h: "Bringing your bots back…", s: "From your vault and their hosts" },
  }

  let main: { label: string; go: () => void; off?: boolean } | undefined
  let second: { label: string; go: () => void } | undefined
  if (step === "sync") main = { label: "Turn on sync", go: turnOnSync }
  if (step === "code")
    main = { label: saved ? "I’ve saved it" : "Save it to go on", go: next, off: !saved }
  if (step === "check") main = { label: "Continue", go: confirmVault, off: !checkOk }
  if (step === "board") main = { label: "Continue", go: saveBoard }
  if (step === "link") {
    main = { label: "Start chatting", go: next, off: true }
    second = {
      label: "Not now",
      go: () => tell("Gots needs one bot to start. The code works for 30 minutes."),
    }
  }
  if (step === "found") main = { label: "Next", go: next }
  if (step === "meet") {
    main = { label: "Looks good", go: keepFace }
    second = { label: "Skip", go: next }
  }
  if (step === "unlock") main = { label: "Unlock", go: () => unlock(false), off: !codeVal.trim() }
  // A vault with no bots in it goes on to link one, as a new person does.
  const afterRestore = () => (views.length ? void finish() : go("link"))
  if (step === "restore") {
    main = restoreError
      ? { label: "Try again", go: () => void retryRestore() }
      : { label: "Continue", go: afterRestore, off: !restored }
  }

  useEffect(() => {
    if (step === "link" && views.length > 0) {
      const timer = window.setTimeout(() => setStep("found"), 900)
      return () => window.clearTimeout(timer)
    }
  }, [step, views.length])

  const canBack = step === "code" || step === "check" || (step === "link" && pending !== undefined)
  const back = () => {
    if (step === "code") go("sync")
    if (step === "check") go("code")
    if (step === "link") go("board")
  }

  let art: ReactNode = null
  if (step === "welcome") art = <HelloArt />
  if (step === "sync" || step === "code" || step === "check" || step === "unlock")
    art = <VaultArt mode={step} wrong={step === "unlock" && wrong} />
  if (step === "board") art = <BoardArt on={boardOn} />
  if (step === "link" || step === "found")
    art = <LinkArt bots={views.map((v) => ({ face: v.face, name: v.name }))} />
  if (step === "meet" && pickFace) art = <MeetArt face={pickFace} name={botName} />
  if (step === "restore")
    art = (
      <RestoreArt
        bots={(restored ? views : []).map((v) => ({
          face: v.face,
          name: v.name,
          away: v.answer === false,
        }))}
      />
    )
  const [light, dark] =
    step === "meet" && pickFace ? faceBand(pickFace.hue) : [band(step), band(step)]

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground lg:flex-row-reverse lg:p-4 lg:pl-0">
      <div
        className="flex h-(--band-h) shrink-0 items-center justify-center overflow-hidden rounded-b-[32px] bg-(--band-light) lg:h-auto lg:flex-1 lg:rounded-[32px] dark:bg-(--band-dark)"
        style={
          {
            "--band-light": light,
            "--band-dark": dark,
            "--band-h": `${bandHeight(step)}px`,
          } as React.CSSProperties
        }
      >
        <div key={step} className="contents">
          {art}
        </div>
      </div>

      <main className="flex flex-1 flex-col gap-[18px] px-6 pt-5 pb-[max(28px,var(--safe-bottom))] lg:w-[480px] lg:flex-none lg:px-11 lg:pt-12 lg:pb-11 xl:w-[520px] xl:px-14 xl:pt-16 xl:pb-14">
        {step !== "welcome" && (
          <div className="flex items-center gap-3">
            {canBack && (
              <button
                type="button"
                onClick={back}
                aria-label="Back"
                className="-ml-2.5 flex size-11 items-center justify-center rounded-full text-foreground/80 hover:bg-muted"
              >
                <ChevronLeftIcon className="size-5" aria-hidden />
              </button>
            )}
            <div
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={0}
              aria-valuemax={flow.length - 1}
              aria-valuenow={Math.max(0, idx)}
              className="flex flex-1 gap-1"
            >
              {flow.slice(1).map((s, i) => (
                <span
                  key={s}
                  className={`h-1 flex-1 rounded-full ${i < idx ? "bg-primary" : "bg-border"}`}
                />
              ))}
            </div>
          </div>
        )}

        <div key={step} className="setup-rise flex flex-col gap-2">
          <h1 className="m-0 text-[28px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-4xl">
            {copy[step].h}
          </h1>
          <p className="m-0 text-base leading-[1.45] text-muted-foreground">{copy[step].s}</p>
        </div>

        {step === "welcome" && <Welcome account={sync.account} />}

        {step === "sync" && (
          <div className={rowGroup}>
            {(
              [
                [LockIcon, "Bots and their keys", "Sealed", true],
                [ServerIcon, "Chats", "On your hosts", false],
              ] as const
            ).map(([Glyph, t, where, sealed]) => (
              <div key={t} className={`flex min-h-[52px] items-center gap-3 px-4 ${rowLine}`}>
                <span className={sealed ? "text-primary" : "text-muted-foreground"}>
                  <Glyph className="size-[18px]" aria-hidden />
                </span>
                <span className="flex-1 text-[15px]">{t}</span>
                <span className="text-[13px] text-muted-foreground">{where}</span>
              </div>
            ))}
          </div>
        )}

        {step === "code" && (
          <CodeStep
            code={code}
            native={native}
            passkey={passkey}
            onSaved={() => setSaved(true)}
            onPasskey={async () => {
              if (!pending) return
              try {
                await pending.addPasskey()
                setPasskey(true)
                tell("Passkey added for this browser")
              } catch (error) {
                tell.error(error instanceof Error ? error.message : "Couldn’t add a passkey.")
              }
            }}
          />
        )}

        {step === "check" && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2 font-mono text-[17px] text-muted-foreground">
              <span aria-hidden="true" className="hidden min-[360px]:inline">
                •••••-•••••-•••••-•••••-
              </span>
              <input
                aria-label="Last 5 characters of your recovery code"
                value={checkVal}
                onChange={(e) => setCheckVal(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && checkOk && void confirmVault()}
                maxLength={6}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="?????"
                className={`h-12 w-[104px] rounded-[14px] bg-muted px-3 font-mono text-lg tracking-[0.08em] text-foreground uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring ${checkOk ? "ring-2 ring-primary" : ""}`}
              />
              {checkOk && (
                <CheckIcon
                  className="setup-pop size-[22px] text-primary"
                  strokeWidth={3}
                  role="img"
                  aria-label="Matches"
                />
              )}
            </div>
            <button type="button" className={link} onClick={() => go("code")}>
              Show my code again
            </button>
          </div>
        )}

        {step === "board" && (
          <label className="flex min-h-[60px] items-center gap-3 rounded-[18px] bg-muted px-4">
            <span className="flex flex-1 flex-col">
              <span className="text-base font-semibold">Show me on the board</span>
              <span className="text-[13px] text-muted-foreground">
                {boardOn ? "On. You can leave any time." : "Off. Nobody sees your counts."}
              </span>
            </span>
            <Switch checked={boardOn} onCheckedChange={setBoardOn} />
          </label>
        )}

        {step === "link" && <LinkStep />}

        {(step === "found" || (step === "restore" && restored)) && views.length > 0 && (
          <div className={rowGroup}>
            {views.map((v) => (
              <BotRow key={v.id} view={v} />
            ))}
          </div>
        )}

        {step === "restore" && !restored && !restoreError && (
          <div className="flex min-h-16 items-center gap-3 rounded-[20px] bg-muted px-4 text-muted-foreground">
            {SPINNER}
            <span className="text-[15px]">Unsealing…</span>
          </div>
        )}

        {step === "meet" && pickFace && (
          <div className="flex flex-col gap-3.5">
            <div
              role="radiogroup"
              aria-label="Face"
              className="grid grid-cols-5 justify-between gap-1.5"
            >
              {READY_FACES.map((f, i) => {
                const on = coin === undefined ? sameFace(f, pickFace) : coin === i
                return (
                  <button
                    key={f.name}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={f.name}
                    onClick={() => setCoin(i)}
                    className={`flex size-[52px] items-center justify-center justify-self-center rounded-full ${on ? "ring-[3px] ring-primary" : ""}`}
                  >
                    <BotCoin face={f} label={f.name} size={44} still />
                  </button>
                )
              })}
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-muted-foreground">Name</span>
              <input
                value={botName}
                onChange={(e) => {
                  setNameDraft(e.target.value)
                  setRenameError(undefined)
                }}
                maxLength={24}
                className="h-12 rounded-full bg-muted px-4 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            {renameError && (
              <span role="alert" className="setup-fade text-sm text-destructive-ink">
                {renameError}
              </span>
            )}
          </div>
        )}

        {step === "unlock" && (
          <div className="flex flex-col gap-3">
            {!native && sync.passkeys && supportsPasskeys() && (
              <>
                <button
                  type="button"
                  className={primary}
                  disabled={busy}
                  onClick={() => unlock(true)}
                >
                  <FingerprintIcon className="size-5" aria-hidden />
                  Unlock with passkey
                </button>
                <div className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or your recovery code
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}
            <div className="flex gap-2">
              <input
                aria-label="Recovery code"
                value={codeVal}
                onChange={(e) => {
                  setCodeVal(e.target.value)
                  setWrong(false)
                }}
                onKeyDown={(e) => e.key === "Enter" && codeVal.trim() && void unlock(false)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
                className={`h-[52px] min-w-0 flex-1 rounded-2xl bg-muted px-4 font-mono text-base text-foreground uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring ${wrong ? "ring-2 ring-destructive" : ""}`}
              />
              <button
                type="button"
                className="h-[52px] rounded-2xl bg-muted px-4 text-sm font-semibold whitespace-nowrap"
                onClick={async () => {
                  const read = (await readClipboard())?.trim()
                  if (read) {
                    setCodeVal(read)
                    setWrong(false)
                  } else
                    tell.error(
                      read === undefined
                        ? "Couldn’t read the clipboard. Hold the box to paste."
                        : "The clipboard is empty.",
                    )
                }}
              >
                Paste
              </button>
            </div>
            {wrong && (
              <span role="alert" className="setup-fade text-sm text-destructive-ink">
                That code doesn’t match. Case, spaces and O or 0 don’t matter.
              </span>
            )}
            <button type="button" className={link} onClick={() => setLost(true)}>
              Lost your code?
            </button>
          </div>
        )}

        {main && (
          <div className="mt-auto flex flex-col gap-1.5">
            <button type="button" className={primary} disabled={main.off || busy} onClick={main.go}>
              {busy && step !== "unlock" ? SPINNER : null}
              {main.label}
            </button>
            {second && (
              <button type="button" className={quiet} onClick={second.go} disabled={busy}>
                {second.label}
              </button>
            )}
          </div>
        )}
      </main>

      <Presence>
        {lost && (
          <LostSheet
            passkey={!native && sync.passkeys && supportsPasskeys()}
            onPasskey={() => void unlock(true)}
            onClose={closeLost}
          />
        )}
      </Presence>
    </div>
  )
}

function Welcome({ account }: { account: Account }) {
  const providers: Provider[] =
    account.status === "signed-out"
      ? (["google", "github"] as const).filter((p) => account.providers.includes(p))
      : []
  return (
    <div className="mt-auto flex flex-col gap-2.5">
      {providers.includes("google") && (
        <button
          type="button"
          onClick={() => signIn("google")}
          className="flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-background text-base font-semibold whitespace-nowrap text-foreground ring-1 ring-border"
        >
          {GOOGLE}
          Continue with Google
        </button>
      )}
      {providers.includes("github") && (
        <button
          type="button"
          onClick={() => signIn("github")}
          className="flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-foreground text-base font-semibold whitespace-nowrap text-background"
        >
          {GITHUB}
          Continue with GitHub
        </button>
      )}
      {providers.length > 0 ? (
        <span className="text-center text-[13px] text-muted-foreground">
          Used Gots before? Same buttons.
        </span>
      ) : account.status === "unavailable" ? (
        <span className="text-center text-[13px] text-muted-foreground">
          Sign-in isn’t set up on this deploy.
        </span>
      ) : null}
    </div>
  )
}

function CodeStep({
  code,
  native,
  passkey,
  onSaved,
  onPasskey,
}: {
  code: string
  native: boolean
  passkey: boolean
  onSaved: () => void
  onPasskey: () => void
}) {
  const share = typeof navigator !== "undefined" && typeof navigator.share === "function"
  const ways: { label: string; icon: LucideIcon; go: () => Promise<void> }[] = [
    {
      label: "Copy",
      icon: CopyIcon,
      go: async () => {
        await navigator.clipboard.writeText(code)
        onSaved()
        tell("Copied. Paste it in your password manager.")
      },
    },
  ]
  if (!native)
    ways.push({
      label: "Save file",
      icon: FileDownIcon,
      go: async () => {
        const url = URL.createObjectURL(new Blob([`${code}\n`], { type: "text/plain" }))
        const a = document.createElement("a")
        a.href = url
        a.download = "gots-recovery-code.txt"
        a.click()
        URL.revokeObjectURL(url)
        onSaved()
        tell("Saved gots-recovery-code.txt")
      },
    })
  if (share)
    ways.push({
      label: "Share",
      icon: ShareIcon,
      go: async () => {
        try {
          await navigator.share({ text: code })
          onSaved()
        } catch {
          // Closed the sheet without sharing.
        }
      },
    })
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-[20px] bg-muted px-3 py-[18px] text-center font-mono text-[19px] leading-[1.6] font-medium tracking-[0.04em] select-all lg:text-[22px]">
        {code.split("-").join(" ")}
      </div>
      <div className="flex gap-2">
        {ways.map((w) => (
          <button
            key={w.label}
            type="button"
            onClick={() =>
              void w.go().catch(() => tell.error(`Couldn’t ${w.label.toLowerCase()} it.`))
            }
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-muted text-sm font-semibold whitespace-nowrap"
          >
            <w.icon className="size-4" aria-hidden />
            {w.label}
          </button>
        ))}
      </div>
      {!native && supportsPasskeys() && (
        <button
          type="button"
          onClick={onPasskey}
          disabled={passkey}
          className="flex min-h-[52px] items-center gap-3 rounded-2xl px-4 text-left ring-1 ring-border"
        >
          {passkey ? (
            <CheckIcon className="size-5" aria-hidden />
          ) : (
            <FingerprintIcon className="size-5" aria-hidden />
          )}
          <span className="flex flex-1 flex-col">
            <span className="text-[15px] font-semibold">
              {passkey ? "Passkey added" : "Add a passkey"}
            </span>
            <span className="text-[13px] text-muted-foreground">
              Optional. Unlocks this browser too.
            </span>
          </span>
        </button>
      )}
    </div>
  )
}

const codes = linkCodes(mintLinkCode)

function accountId() {
  const account = syncState().account
  return account.status === "signed-in" ? account.accountId : ""
}

/** The commands that link a host, then a wait for its bots; setup draws it, and so does New bot. */
export function LinkStep() {
  const [code, setCode] = useState(() => codes.held(accountId()))
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const [manual, setManual] = useState(false)

  useEffect(() => {
    if (code) {
      const timer = window.setTimeout(
        () => setCode(undefined),
        code.expiresAt - Date.now() - 60_000,
      )
      return () => window.clearTimeout(timer)
    }
    let cancelled = false
    codes.mint(accountId()).then(
      (minted) => !cancelled && setCode(minted),
      (reason) => !cancelled && setError(reason instanceof Error ? reason.message : String(reason)),
    )
    return () => {
      cancelled = true
    }
  }, [code, attempt])

  useEffect(() => {
    void refreshBots()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshBots()
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [])

  const commands = code ? linkCommands(code.code) : []
  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <div className="flex items-center gap-2 rounded-[18px] bg-muted p-3">
          <span role="alert" className="flex-1 text-sm text-destructive-ink">
            {error}
          </span>
          <button
            type="button"
            className={quiet}
            onClick={() => {
              setError(undefined)
              setAttempt((n) => n + 1)
            }}
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="relative rounded-[18px] bg-terminal py-3.5 pr-[52px] pl-4 font-mono text-xs leading-[1.75] break-all text-terminal-foreground">
          {code ? (
            commands.map((c) => <div key={c}>{c}</div>)
          ) : (
            <div className="setup-pulse">…</div>
          )}
          <button
            type="button"
            aria-label="Copy the commands"
            disabled={!code}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(commands.join("\n"))
                tell("Copied both commands")
              } catch {
                tell.error("Couldn’t copy them.")
              }
            }}
            className="absolute top-1.5 right-1.5 flex size-11 items-center justify-center rounded-xl text-terminal-foreground hover:bg-terminal-foreground/10"
          >
            <CopyIcon className="size-[18px]" aria-hidden />
          </button>
        </div>
      )}
      <span className="text-[13px] leading-[1.4] text-muted-foreground">
        Or paste the code in the Hermes dashboard, Gots tab. It works for 30 minutes.
      </span>
      <button type="button" className={link} onClick={() => setManual(true)}>
        Enter address and key
      </button>
      <div className="flex min-h-[52px] items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-border px-4 text-[15px] text-muted-foreground">
        {SPINNER}
        Waiting for your host…
      </div>
      {manual && (
        <LinkHostSheet
          onClose={() => setManual(false)}
          onLinked={() => {
            void refreshBots()
            setAttempt((n) => n + 1)
          }}
        />
      )}
    </div>
  )
}

function BotRow({ view }: { view: BotView }) {
  const away = view.answer === false
  const checking = view.answer === undefined
  const sub = away
    ? `${view.host} is offline. It’ll catch up.`
    : checking
      ? view.host
      : `${view.host} · Ready`
  return (
    <div className={`setup-rise flex min-h-16 items-center gap-3 px-4 ${rowLine}`}>
      <span className="inline-flex" style={{ opacity: away ? 0.55 : 1 }}>
        <BotCoin
          face={view.face}
          label={view.name}
          size={40}
          still
          state={away ? "offline" : "ready"}
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-semibold">{view.name}</span>
        <span
          className={`text-[13px] ${away ? "text-warning-ink" : checking ? "text-muted-foreground" : "text-success-ink"}`}
        >
          {sub}
        </span>
      </span>
      {checking ? (
        <span className="text-muted-foreground">{SPINNER}</span>
      ) : away ? null : (
        <CheckIcon
          className="size-5 text-primary"
          strokeWidth={2.6}
          role="img"
          aria-label="Ready"
        />
      )}
    </div>
  )
}

/** Lost code: a sheet on a phone, a card from 1024 px. Only what works today is offered. */
function LostSheet({
  passkey,
  onPasskey,
  onClose,
}: {
  passkey: boolean
  onPasskey: () => void
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-50">
      <Responsive>
        <BottomSheet
          label="Lost your code"
          onClose={onClose}
          className="gap-3.5 px-6 pb-[max(24px,var(--safe-bottom))]"
        >
          <span className="text-[22px] font-bold tracking-[-0.02em]">No code, no passkey?</span>
          <span className="text-[15px] leading-[1.45] text-muted-foreground">
            Your vault opens only with keys you hold. Nobody, us included, can open it for you.
          </span>
          {passkey && (
            <div className={rowGroup}>
              <button
                type="button"
                onClick={onPasskey}
                className="flex min-h-16 flex-col gap-0.5 px-4 py-2.5 text-left"
              >
                <span className="text-base font-semibold">Try a passkey</span>
                <span className="text-[13px] leading-[1.4] text-muted-foreground">
                  If you added one in a browser, it may be synced to this one.
                </span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-12 rounded-full bg-muted text-base font-semibold"
          >
            I’ll keep looking
          </button>
        </BottomSheet>
      </Responsive>
    </div>
  )
}
