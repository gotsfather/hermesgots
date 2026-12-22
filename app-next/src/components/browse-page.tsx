/**
 * A bot's tabs in your own Chrome with its host behind them: the list on its profile's Browser tab,
 * and one tab's own page, where you watch it, take it over and give it back.
 */
import { useRef, useState } from "react"

import { Banner, Retry } from "@/components/banner"
import { BrowseView, OpenTabs } from "@/components/browse-parts"
import { Quiet } from "@/components/profile-pages"
import { SettingsRow, SettingsSection } from "@/components/profile-parts"
import {
  browseFix,
  browseLine,
  tabName,
  type BrowseAction,
  type BrowseField,
  type BrowseTab,
} from "@/lib/browse"
import {
  closeBrowseTab,
  holdBrowseTab,
  sendBrowse,
  useBrowse,
  useBrowseFrame,
} from "@/lib/browse-host"
import type { HostConnection } from "@/lib/plugin-info"
import { words } from "@/lib/profile-words"
import { tell } from "@/lib/tell"
import { RadioIcon } from "lucide-react"

/** Open tabs, drawn only for a bot that uses your Chrome through browse. */
export function OpenTabsHere({
  name,
  host,
  onOpen,
}: {
  name: string
  host: HostConnection
  onOpen: (tab: number) => void
}) {
  const browse = useBrowse(host, true, name)
  const [closing, setClosing] = useState<number>()
  const record = browse.record
  if (!record)
    return browse.failed ? (
      <Banner action={<Retry onRetry={async () => browse.again()} />}>{browse.failed}</Banner>
    ) : null
  if (record.mode === "builtin") return null
  if (record.status !== "ready")
    return (
      <SettingsSection title="Open tabs">
        <SettingsRow
          icon={RadioIcon}
          title={browseLine(record.status)}
          sub={browseFix(record.status)}
        />
      </SettingsSection>
    )
  const close = async (tab: BrowseTab) => {
    setClosing(tab.id)
    try {
      await closeBrowseTab(host, tab.id)
      browse.keep({ ...record, tabs: record.tabs.filter((one) => one.id !== tab.id) })
    } catch (error) {
      tell.error(words(error, "The tab didn’t close."))
    } finally {
      setClosing(undefined)
    }
  }
  return (
    <OpenTabs
      name={name}
      tabs={record.tabs}
      closing={closing}
      onOpen={(tab) => onOpen(tab.id)}
      onClose={(tab) => void close(tab)}
    />
  )
}

interface Queued {
  action: BrowseAction
  done: ((took: boolean) => void)[]
}

export function BrowseTabPage({
  name,
  host,
  tab,
}: {
  name: string
  host: HostConnection
  tab: number | undefined
}) {
  const { frame, failed, gone, now } = useBrowseFrame(host, tab)
  const [field, setField] = useState<BrowseField>()
  const [busy, setBusy] = useState(false)
  const queue = useRef<Queued[]>([])
  const sending = useRef(false)

  // One at a time, in the order they were made: a letter must not overtake the tap before it.
  const drain = async () => {
    if (sending.current || tab === undefined) return
    sending.current = true
    for (let next = queue.current.shift(); next; next = queue.current.shift()) {
      const { action, done } = next
      try {
        const found = await sendBrowse(host, tab, action)
        if (action.type !== "text" && action.type !== "scroll") setField(found)
        done.forEach((one) => one(true))
      } catch (error) {
        // What was queued behind it was meant for a page that never got there.
        const dropped = queue.current.splice(0)
        for (const one of [...done, ...dropped.flatMap((q) => q.done)]) one(false)
        tell.error(words(error, "The page didn’t take that."))
      }
      now()
    }
    sending.current = false
  }
  const act = (action: BrowseAction) =>
    new Promise<boolean>((resolve) => {
      const last = queue.current.at(-1)
      if (action.type === "scroll" && last?.action.type === "scroll") {
        last.action = { ...action, dy: action.dy + last.action.dy }
        last.done.push(resolve)
      } else queue.current.push({ action, done: [resolve] })
      void drain()
    })
  const hold = async (held: boolean) => {
    if (tab === undefined) return
    setBusy(true)
    try {
      await holdBrowseTab(host, tab, held)
      setField(undefined)
      now()
    } catch (error) {
      tell.error(words(error, held ? "Couldn’t take it over." : "Couldn’t give it back."))
    } finally {
      setBusy(false)
    }
  }

  if (tab === undefined || gone) return <Quiet>That tab is closed.</Quiet>
  const notice = failed && <Banner action={<Retry onRetry={async () => now()} />}>{failed}</Banner>
  if (!frame)
    return (
      notice || (
        <div role="status" data-skeleton="browse-page" className="m-skeleton flex flex-col gap-3">
          <span className="sr-only">Opening the tab…</span>
          <span aria-hidden className="m-skeleton-block h-11 rounded-full" />
          <span aria-hidden className="m-skeleton-block aspect-[5/3] rounded-[20px]" />
          <span aria-hidden className="m-skeleton-block h-12 rounded-full" />
        </div>
      )
    )
  return (
    <section aria-label={tabName(frame)} className="m-loaded">
      <BrowseView
        name={name}
        frame={frame}
        notice={notice}
        field={field}
        busy={busy}
        onHold={(held) => void hold(held)}
        onAct={act}
      />
    </section>
  )
}
