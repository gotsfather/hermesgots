import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useLiveQuery } from "dexie-react-hooks"
import { toast } from "sonner"

import { BotCoin } from "@/components/bot-coin"
import {
  BoardArt,
  HelloArt,
  LinkArt,
  MeetArt,
  RestoreArt,
  VaultArt,
} from "@/components/setup/setup-art"
import { signIn, type Account, type Provider } from "@/lib/account"
import { joinCommunity, leaveCommunity, useCommunity } from "@/lib/community"
import { db, updateProfile, writeSetting, type Profile } from "@/lib/db"
import { READY_FACES, faceOf, sameFace, type Face } from "@/lib/face"
import { renameBot, useHostAnswers, hostLabel } from "@/lib/bots"
import { isNative } from "@/lib/platform"
import { linkCommands, mintLinkCode, type LinkCode } from "@/lib/registry"
import {
  refreshBots,
  setUpSync,
  syncNow,
  unlockSyncWithPasskey,
  unlockSyncWithRecoveryCode,
  useSyncState,
  type PendingSetup,
} from "@/lib/sync"
import { setupStep, type Step } from "@/lib/setup-step"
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

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  )
}

const I = {
  copy: "M8 8h12v12H8zM4 16V4h12",
  file: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v4a2 2 0 0 0 2 2h4M12 18v-6M9 15l3 3 3-3",
  share: "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13",
  check: "M20 6 9 17l-5-5",
  finger:
    "M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4M14 13.12c0 2.38 0 6.38-1 8.88M17.29 21.02c.12-.6.43-2.3.5-3.02M2 12a10 10 0 0 1 18-6M2 16h.01M21.8 16c.2-2 .131-5.354 0-6M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2M8.65 22c.21-.66.45-1.32.57-2M9 6.8a6 6 0 0 1 9 5.2v2",
  lock: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",
  server: "M4 3h16v7H4zM4 14h16v7H4zM8 6.5h.01M8 17.5h.01",
  back: "m15 18-6-6 6-6",
}

const SPINNER = (
  <svg
    aria-hidden="true"
    className="setup-spin"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
  >
    <path d="M21 12a9 9 0 1 1-6.2-8.56" />
  </svg>
)

/** The art band's tint for each step, light and dark. */
function tint(step: Step, hue = 150): [string, string] {
  const h = step === "board" ? 255 : step === "meet" ? hue : 150
  if (step === "link") return [`oklch(0.95 0.01 ${h})`, `oklch(0.22 0.01 ${h})`]
  const c =
    step === "welcome" || step === "found" || step === "meet" || step === "restore" ? 0.03 : 0.02
  return [`oklch(0.96 ${c} ${h})`, `oklch(0.24 ${c} ${h})`]
}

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
const link =
  "h-11 self-start text-sm font-semibold whitespace-nowrap text-[oklch(0.45_0.13_150)] dark:text-[oklch(0.75_0.13_150)]"

interface BotView {
  id: string
  name: string
  face: Face
  host: string
  answer: boolean | undefined
}

export function Setup({ onDone }: { onDone: () => void }) {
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

  const [step, setStep] = useState<Step>(() => setupStep(sync, bots.length))
  const [who, setWho] = useState<"new" | "back">(step === "unlock" ? "back" : "new")

  // A sign-in that lands without a reload (Android) moves the first step on by itself.
  const derived = profiles === undefined ? undefined : setupStep(sync, bots.length)
  if (step === "welcome" && derived && derived !== "welcome") {
    setWho(derived === "unlock" ? "back" : "new")
    setStep(derived)
  }

  const flow = who === "back" ? BACK : NEW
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
  const [coin, setCoin] = useState<number>()
  const [nameDraft, setNameDraft] = useState<string>()
  const [renameError, setRenameError] = useState<string>()
  const { me, setMe } = useCommunity()
  const native = isNative()

  const first = bots[0] as Profile | undefined
  const firstView = views[0]
  const pickFace = coin === undefined ? firstView?.face : READY_FACES[coin]
  const botName = nameDraft ?? first?.name ?? "Hermes"

  const finish = async () => {
    await writeSetting("setupDone", true)
    onDone()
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
      toast.error(error instanceof Error ? error.message : "Couldn’t turn on sync.")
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
      toast.error(error instanceof Error ? error.message : "Couldn’t save your vault.")
    } finally {
      setBusy(false)
    }
  }

  const saveBoard = async () => {
    setBusy(true)
    try {
      const joined = me?.joined === true
      // A failed read (`null`) is compared as not joined, so the switch's position is what is sent.
      if (me !== undefined && boardOn !== joined) {
        setMe(boardOn ? await joinCommunity() : await leaveCommunity())
      }
      next()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn’t change the leaderboard.")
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
      await syncNow()
      setRestored(true)
    } catch (error) {
      if (withPasskey)
        toast.error(error instanceof Error ? error.message : "That passkey didn’t work.")
      else setWrong(true)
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

  // Copy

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
      ? { h: "Your bots are back", s: `${ready} ${ready === 1 ? "bot" : "bots"} and their chats` }
      : { h: "Bringing your bots back…", s: "From your vault and their hosts" },
  }

  // Main and second buttons

  let main: { label: string; go: () => void; off?: boolean } | undefined
  let second: { label: string; go: () => void } | undefined
  if (step === "sync") main = { label: "Turn on sync", go: turnOnSync }
  if (step === "code")
    main = { label: saved ? "I’ve saved it" : "Save it to go on", go: next, off: !saved }
  if (step === "check") main = { label: "Continue", go: confirmVault, off: !checkOk }
  if (step === "board") main = { label: "Continue", go: saveBoard, off: me === undefined }
  if (step === "link") {
    main = { label: "Start chatting", go: next, off: true }
    second = {
      label: "Not now",
      go: () => toast("Gots needs one bot to start. The code works for 30 minutes."),
    }
  }
  if (step === "found") main = { label: "Next", go: next }
  if (step === "meet") {
    main = { label: "Looks good", go: keepFace }
    second = { label: "Skip", go: next }
  }
  if (step === "unlock") main = { label: "Unlock", go: () => unlock(false), off: !codeVal.trim() }
  if (step === "restore") {
    main = {
      label: "Continue",
      go: () => (views.length ? void finish() : (setWho("new"), go("link"))),
      off: !restored,
    }
  }

  // Leaving the link step once a bot has joined.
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

  // Art

  let art: ReactNode = null
  if (step === "welcome") art = <HelloArt />
  if (step === "sync" || step === "code" || step === "check" || step === "unlock")
    art = <VaultArt mode={step} wrong={step === "unlock" && wrong} />
  if (step === "board") art = <BoardArt on={boardOn} />
  if (step === "link" || step === "found")
    art = <LinkArt bots={views.map((v) => ({ face: v.face, name: v.name }))} wide={false} />
  if (step === "meet" && pickFace) art = <MeetArt face={pickFace} name={botName} wide={false} />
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
  const [light, dark] = tint(step, step === "meet" ? pickFace?.hue : undefined)

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground md:flex-row-reverse md:p-4 md:pl-0">
      {/* The stage: art that shows what the step does. */}
      <div
        className="setup-band flex shrink-0 items-center justify-center overflow-hidden rounded-b-[32px] bg-[var(--band-light)] md:h-auto md:flex-1 md:rounded-[32px] dark:bg-[var(--band-dark)]"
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

      {/* The panel: words, the control, one green button. */}
      <main className="flex flex-1 flex-col gap-[18px] px-6 pt-5 pb-[max(28px,env(safe-area-inset-bottom))] md:w-[480px] md:flex-none md:px-11 md:pt-12 md:pb-11 lg:w-[520px] lg:px-14 lg:pt-16 lg:pb-14">
        {step !== "welcome" && (
          <div className="flex items-center gap-3">
            {canBack && (
              <button
                type="button"
                onClick={back}
                aria-label="Back"
                className="-ml-2.5 flex size-11 items-center justify-center rounded-full text-foreground/80 hover:bg-muted"
              >
                <Icon d={I.back} size={20} />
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
          <h1 className="m-0 text-[28px] leading-[1.15] font-bold tracking-[-0.02em] md:text-4xl">
            {copy[step].h}
          </h1>
          <p className="m-0 text-base leading-[1.45] text-muted-foreground">{copy[step].s}</p>
        </div>

        {step === "welcome" && <Welcome account={sync.account} />}

        {step === "sync" && (
          <div className={rowGroup}>
            {(
              [
                [I.lock, "Bots and their keys", "Sealed", true],
                [I.lock, "App settings", "Sealed", true],
                [I.server, "Chats", "On your hosts", false],
              ] as const
            ).map(([icon, t, where, sealed]) => (
              <div key={t} className={`flex min-h-[52px] items-center gap-3 px-4 ${rowLine}`}>
                <span className={sealed ? "text-primary" : "text-muted-foreground"}>
                  <Icon d={icon} />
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
                toast("Passkey added for this browser")
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Couldn’t add a passkey.")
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
                <svg
                  className="setup-pop text-primary"
                  role="img"
                  aria-label="Matches"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={I.check} />
                </svg>
              )}
            </div>
            <button type="button" className={link} onClick={() => go("code")}>
              Show my code again
            </button>
          </div>
        )}

        {step === "board" && (
          <button
            type="button"
            role="switch"
            aria-checked={boardOn}
            onClick={() => setBoardOn(!boardOn)}
            className="flex min-h-[60px] items-center gap-3 rounded-[18px] bg-muted px-4 text-left"
          >
            <span className="flex flex-1 flex-col">
              <span className="text-base font-semibold">Show me on the board</span>
              <span className="text-[13px] text-muted-foreground">
                {boardOn ? "On. You can leave any time." : "Off. Nobody sees your counts."}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`relative h-[26px] w-11 rounded-full ${boardOn ? "bg-primary" : "bg-border"}`}
            >
              <span
                className="absolute top-[3px] size-5 rounded-full bg-white shadow-[0_1px_3px_oklch(0_0_0/0.2)] transition-[left]"
                style={{ left: boardOn ? 21 : 3 }}
              />
            </span>
          </button>
        )}

        {step === "link" && <LinkStep />}

        {(step === "found" || (step === "restore" && restored)) && views.length > 0 && (
          <div className={rowGroup}>
            {views.map((v) => (
              <BotRow key={v.id} view={v} restore={step === "restore"} />
            ))}
          </div>
        )}

        {step === "restore" && !restored && (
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
                  <Icon d={I.finger} size={20} />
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
                className={`h-[52px] min-w-0 flex-1 rounded-2xl bg-muted px-4 font-mono text-sm tracking-[0.02em] text-foreground uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring ${wrong ? "ring-2 ring-destructive" : ""}`}
              />
              <button
                type="button"
                className="h-[52px] rounded-2xl bg-muted px-4 text-sm font-semibold whitespace-nowrap"
                onClick={async () => {
                  try {
                    setCodeVal(await navigator.clipboard.readText())
                    setWrong(false)
                  } catch {
                    toast.error("Couldn’t read the clipboard.")
                  }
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

      {lost && (
        <LostSheet
          passkey={!native && sync.passkeys && supportsPasskeys()}
          onPasskey={() => void unlock(true)}
          onClose={() => setLost(false)}
        />
      )}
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
          className="flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-[oklch(0.205_0_0)] text-base font-semibold whitespace-nowrap text-[oklch(0.985_0_0)] dark:bg-[oklch(0.985_0_0)] dark:text-[oklch(0.205_0_0)]"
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
  const ways: { label: string; icon: string; go: () => Promise<void> }[] = [
    {
      label: "Copy",
      icon: I.copy,
      go: async () => {
        await navigator.clipboard.writeText(code)
        onSaved()
        toast("Copied. Paste it in your password manager.")
      },
    },
  ]
  if (!native)
    ways.push({
      label: "Save file",
      icon: I.file,
      go: async () => {
        const url = URL.createObjectURL(new Blob([`${code}\n`], { type: "text/plain" }))
        const a = document.createElement("a")
        a.href = url
        a.download = "gots-recovery-code.txt"
        a.click()
        URL.revokeObjectURL(url)
        onSaved()
        toast("Saved gots-recovery-code.txt")
      },
    })
  if (share)
    ways.push({
      label: "Share",
      icon: I.share,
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
      <div className="rounded-[20px] bg-muted px-3 py-[18px] text-center font-mono text-[19px] leading-[1.6] font-medium tracking-[0.04em] select-all md:text-[22px]">
        {code.split("-").join(" ")}
      </div>
      <div className="flex gap-2">
        {ways.map((w) => (
          <button
            key={w.label}
            type="button"
            onClick={() =>
              void w.go().catch(() => toast.error(`Couldn’t ${w.label.toLowerCase()} it.`))
            }
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-muted text-sm font-semibold whitespace-nowrap"
          >
            <Icon d={w.icon} size={16} />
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
          <Icon d={passkey ? I.check : I.finger} size={20} />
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

/** One code per app run until it expires, so stepping back and forth shows the same command. */
let current: LinkCode | undefined
let minting: Promise<LinkCode> | undefined

function mint() {
  minting ??= mintLinkCode().finally(() => {
    minting = undefined
  })
  return minting
}

/** The commands that link a host, then a wait for its bots; setup draws it, and so does New bot. */
export function LinkStep() {
  const [code, setCode] = useState(() =>
    current && current.expiresAt - Date.now() > 60_000 ? current : undefined,
  )
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (code) {
      const timer = window.setTimeout(
        () => setCode(undefined),
        code.expiresAt - Date.now() - 60_000,
      )
      return () => window.clearTimeout(timer)
    }
    let cancelled = false
    mint().then(
      (minted) => {
        current = minted
        if (!cancelled) setCode(minted)
      },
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
        <div className="relative rounded-[18px] bg-[oklch(0.205_0_0)] py-3.5 pr-[52px] pl-4 font-mono text-xs leading-[1.75] break-all text-[oklch(0.92_0_0)]">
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
                toast("Copied both commands")
              } catch {
                toast.error("Couldn’t copy them.")
              }
            }}
            className="absolute top-1.5 right-1.5 flex size-11 items-center justify-center rounded-xl text-[oklch(0.85_0_0)] hover:bg-white/10"
          >
            <Icon d={I.copy} />
          </button>
        </div>
      )}
      <span className="text-[13px] leading-[1.4] text-muted-foreground">
        Or paste the code in the Hermes dashboard, Gots tab. It works for 30 minutes.
      </span>
      <div className="flex min-h-[52px] items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-border px-4 text-[15px] text-muted-foreground">
        {SPINNER}
        Waiting for your host…
      </div>
    </div>
  )
}

function BotRow({ view, restore }: { view: BotView; restore: boolean }) {
  const away = view.answer === false
  const checking = view.answer === undefined
  const sub = away
    ? `${view.host} is offline. It’ll catch up.`
    : checking
      ? view.host
      : `${view.host} · ${restore ? "Chats ready" : "Ready"}`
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
          className={`text-[13px] ${away ? "text-warning-ink" : checking ? "text-muted-foreground" : "text-[oklch(0.45_0.13_150)] dark:text-[oklch(0.75_0.13_150)]"}`}
        >
          {sub}
        </span>
      </span>
      {checking ? (
        <span className="text-muted-foreground">{SPINNER}</span>
      ) : away ? null : (
        <svg
          role="img"
          aria-label="Ready"
          className="text-primary"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={I.check} />
        </svg>
      )}
    </div>
  )
}

/** Lost code: a sheet on a phone, a dialog on wider screens. Only what works today is offered. */
function LostSheet({
  passkey,
  onPasskey,
  onClose,
}: {
  passkey: boolean
  onPasskey: () => void
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50">
      <div className="setup-fade absolute inset-0 bg-[oklch(0.15_0_0/0.45)]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lost your code"
        className="setup-rise absolute inset-x-0 bottom-0 flex flex-col gap-3.5 rounded-t-[28px] bg-background p-6 pb-[max(24px,env(safe-area-inset-bottom))] md:inset-auto md:top-1/2 md:left-1/2 md:w-[460px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px]"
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
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="h-12 rounded-full bg-muted text-base font-semibold"
        >
          I’ll keep looking
        </button>
      </div>
    </div>
  )
}
