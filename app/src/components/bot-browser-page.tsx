import { useState } from "react"
import { GlobeIcon, MonitorIcon } from "lucide-react"
import { Link, useNavigate } from "react-router"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Caption,
  EditCard,
  EditForm,
  Group,
  PickList,
  PickSurface,
  SwitchRow,
  ValueRow,
  linkRowClass,
  useScreenRefusal,
} from "@/components/settings-chrome"
import { botSubPath, type BotSub } from "@/lib/bot-subs"
import { botTabPath } from "@/lib/bot-tabs"
import type { Profile } from "@/lib/db"
import type { WebBridgeMode } from "@/lib/hermes"
import { BROWSER_MODES, modeShort, stateLine, usesWebBridge, useWebBridge } from "@/lib/webbridge"
import { cn } from "@/lib/utils"

/**
 * A bot's browser (ADR 0230): which one it browses with — the built-in headless browser, Kimi
 * WebBridge beside it, or WebBridge alone — and, where WebBridge is in use, the address its daemon
 * answers at, whether page scripts may run, and how the daemon answered. The host holds all of it,
 * so a write it refuses is shown in its words and every row keeps what the host says.
 */
export function BrowserPage({
  profile,
  sub,
  close,
  large,
}: {
  profile: Profile
  sub?: BotSub
  close: () => void
  large: boolean
}) {
  const navigate = useNavigate()
  const { value, supported, settled, saving, save } = useWebBridge(profile)
  const refusal = useScreenRefusal()
  const [picking, setPicking] = useState(false)
  const [asking, setAsking] = useState<WebBridgeMode | null>(null)
  const open = supported && !saving

  const write = (change: Partial<typeof value>, what: string) =>
    refusal.write(what, () => save({ ...value, ...change }))

  const pick = (mode: WebBridgeMode) => {
    setPicking(false)
    if (mode === value.mode) return
    // Handing a bot the user's own signed-in Chrome is asked once, each time it is handed over.
    if (!usesWebBridge(value.mode) && usesWebBridge(mode)) setAsking(mode)
    else void write({ mode }, "switch this bot's browser")
  }

  const edit = sub?.id === "address" && (
    <EditForm
      label={sub.label ?? "WebBridge address"}
      value={value.url}
      kind="url"
      placeholder={value.defaultUrl}
      surface={large ? "card" : "screen"}
      subject={`webbridge ${profile.id} address`}
      saveable={(next) => next.trim() !== value.url && next.trim() !== ""}
      onSave={async (next) => {
        await save({ ...value, url: next.trim() })
        close()
      }}
      onReset={
        value.url !== value.defaultUrl
          ? async () => {
              await save({ ...value, url: value.defaultUrl })
              close()
            }
          : undefined
      }
      onCancel={close}
    />
  )
  // Below 1024px an edit is the screen the route pushed; from it, a card over the page.
  if (edit && !large) return edit

  const ready = value.status.state === "ready"
  return (
    <>
      <Group>
        <ValueRow
          title="Browser"
          tag="Gots"
          value={settled || supported ? modeShort(value.mode) : "…"}
          muted={!supported}
          disabled={!open}
          busy={saving}
          onClick={() => setPicking(true)}
          data-browser-mode={value.mode}
        />
      </Group>
      {usesWebBridge(value.mode) && (
        <>
          <Caption>Kimi WebBridge</Caption>
          <Group>
            <ValueRow
              title="Address"
              value={value.url}
              disabled={!open}
              onClick={() => navigate(botSubPath(profile.id, "web-browser", "address"))}
              data-webbridge-address
            />
            <ValueRow
              title="Status"
              value={stateLine(value.status.state, value.status.version)}
              muted={!ready}
              data-webbridge-state={value.status.state}
            >
              {value.status.update && (
                <span className="text-sm text-muted-foreground">
                  An update is waiting on your computer
                </span>
              )}
            </ValueRow>
            <SwitchRow
              id={`webbridge-scripts-${profile.id}`}
              title="Page scripts"
              subtitle="Let the bot run scripts and read traffic in pages you're signed in to"
              checked={value.scripts}
              disabled={!open}
              onCheckedChange={(scripts) =>
                void write({ scripts }, scripts ? "turn page scripts on" : "turn page scripts off")
              }
              data-webbridge-scripts={value.scripts ? "on" : "off"}
            />
          </Group>
        </>
      )}
      <PickSurface
        open={picking}
        onOpenChange={setPicking}
        title="Browser"
        data={{ "data-browser-pick": "" }}
      >
        <PickList
          label="Browser"
          options={BROWSER_MODES.map((one) => ({
            id: one.id,
            label: one.label,
            detail: one.detail,
            leading: <BrowserModeIcon mode={one.id} />,
            data: { "data-browser-option": one.id },
          }))}
          selected={value.mode}
          onPick={(id) => pick(id as WebBridgeMode)}
          searchable={false}
        />
      </PickSurface>
      <AlertDialog open={asking !== null} onOpenChange={(next) => !next && setAsking(null)}>
        <AlertDialogContent data-webbridge-confirm>
          <AlertDialogHeader>
            <AlertDialogTitle>Use your own Chrome?</AlertDialogTitle>
            <AlertDialogDescription>
              This bot will act in your Chrome, signed in as you. Anything you can do there, it can
              do. Pages it reads still go to its model.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const mode = asking
                setAsking(null)
                if (mode) void write({ mode }, "switch this bot's browser")
              }}
            >
              Use Chrome
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {edit && (
        <EditCard title={sub!.title} onClose={close}>
          {edit}
        </EditCard>
      )}
    </>
  )
}

/**
 * The profile's Capabilities row for the bot's browser: its title over the browser it uses now, in
 * the accent colour, opening the page that changes it. A host whose plugin predates WebBridge draws
 * no row, as it draws no MCP or Skills row it hasn't got.
 */
export function BrowserCapabilityRow({
  profile,
  onOpen,
}: {
  profile: Profile
  /** What the press does where the page opens in place: the profile's drawer. */
  onOpen?: () => void
}) {
  const { value, supported } = useWebBridge(profile)
  const inside = (
    <>
      <BrowserModeIcon mode={value.mode} className="text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base">Browser</span>
        <span
          className={cn("truncate text-sm", supported ? "text-primary" : "text-muted-foreground")}
          data-browser-row-mode={value.mode}
        >
          {modeShort(value.mode)}
        </span>
      </span>
    </>
  )
  if (onOpen)
    return (
      <button
        type="button"
        data-bot-page="web-browser"
        className={cn(linkRowClass, "w-full text-left")}
        onClick={onOpen}
      >
        {inside}
      </button>
    )
  return (
    <Link
      to={botTabPath(profile.id, "web-browser")}
      data-bot-page="web-browser"
      className={linkRowClass}
    >
      {inside}
    </Link>
  )
}

/**
 * A browser's mark, the same wherever it is named: a screen for the built-in browser, a globe for
 * the user's own Chrome, and both for the two side by side. The Browser tab's rows wear the same two.
 */
export function BrowserModeIcon({ mode, className }: { mode: WebBridgeMode; className?: string }) {
  if (mode === "alongside")
    return (
      <span aria-hidden className={cn("flex shrink-0 items-center -space-x-0.5", className)}>
        <MonitorIcon className="size-4" />
        <GlobeIcon className="size-4" />
      </span>
    )
  const Icon = mode === "webbridge" ? GlobeIcon : MonitorIcon
  return <Icon aria-hidden className={cn("size-5 shrink-0", className)} />
}
