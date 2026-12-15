/**
 * The bot profile, as Detail 4 draws it: face and name, its three files, models, what it can use,
 * how it reaches you and everything else the app already offers. Three labelled tabs replace
 * today's five icons; Threads and Approvals move to the Threads place. Rows, titles and sentences
 * are today's, so only the frames tagged New in the app change what the app does.
 */
import {
  ArrowLeftIcon,
  AudioLinesIcon,
  BellOffIcon,
  BrainIcon,
  CalendarIcon,
  CpuIcon,
  EllipsisIcon,
  EyeIcon,
  GlobeIcon,
  HeartIcon,
  KeyRoundIcon,
  NetworkIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  UserIcon,
  WrenchIcon,
} from "lucide-react"
import { useState } from "react"

import { Banner } from "@/components/banner"
import { HostSettingsView, type HostSettingsRead } from "@/components/host-settings"
import { ProfileFrame } from "@/components/profile-pages"
import type { GeneralSettings } from "@/lib/general-settings"
import { CONFIG_TAB_IDS, CONFIG_TABS } from "@/lib/host-config"
import { BOTS, type Bot } from "./bots"
import { FaceMaker } from "./face-maker"
import { HubScope } from "./hub-scope"
import {
  FileTiles,
  ProfileTabs,
  ProfileTop,
  RightNow,
  NOT_SET,
  SettingsRow,
  SettingsSection,
  type ProfileTab,
} from "./profile-parts"
import { AskOnce, BottomSheet } from "./sheets"
import { todayCounts } from "./threads-data"
import { Toast } from "./hub"

export type ProfileStart =
  | "top"
  | "picture"
  | "rename"
  | "outdated"
  | "middle"
  | "bottom"
  | "advanced"
  | "delete"
  | "upcoming"
  | "browser"
  | "nobrowser"
  | "file"
  | SettingsStart

/** The moments of one of the host's own settings pages, which Advanced settings opens. */
type SettingsStart =
  | "settings"
  | "settingspick"
  | "settingsedit"
  | "settingsreading"
  | "settingsfailed"
  | "settingsnone"

const SETTINGS_STARTS: string[] = [
  "settings",
  "settingspick",
  "settingsedit",
  "settingsreading",
  "settingsfailed",
  "settingsnone",
] satisfies SettingsStart[]

/** Delegation as a host answers it: its own keys, the subagent model drawn apart over them. */
const DELEGATION: GeneralSettings = {
  fields: [
    { key: "delegation.max_iterations", kind: "number", section: "" },
    { key: "delegation.child_timeout_seconds", kind: "number", section: "" },
    { key: "delegation.orchestrator_enabled", kind: "switch", section: "" },
    {
      key: "delegation.reasoning_effort",
      kind: "pick",
      section: "",
      options: ["", "low", "medium", "high"],
    },
  ],
  values: { "delegation.max_iterations": 250, "delegation.orchestrator_enabled": true },
  defaults: { "delegation.child_timeout_seconds": 0, "delegation.reasoning_effort": "" },
}

/** General, for its two keys the host opens only when it starts. */
const GENERAL: GeneralSettings = {
  fields: [
    {
      key: "timezone",
      kind: "pick",
      section: "",
      searchable: true,
      restart: true,
      options: ["Europe/Amsterdam", "Europe/London", "America/New_York", "Asia/Karachi"],
    },
    { key: "max_concurrent_sessions", kind: "number", section: "", restart: true },
    { key: "compression.enabled", kind: "switch", section: "compression" },
  ],
  values: { timezone: "Europe/Amsterdam", max_concurrent_sessions: 8, "compression.enabled": true },
  defaults: { max_concurrent_sessions: 4 },
}

const FILES = [
  { title: "Soul", sub: "Who Hermes is", when: "Edited 2 days ago", icon: HeartIcon },
  { title: "User", sub: "What it knows about you", when: "Edited today", icon: UserIcon },
  { title: "Memory", sub: "What it keeps", when: "Edited today", icon: BrainIcon },
]

const FILE_TEXT: Record<string, string> = {
  Soul: "Calm and brief. Says when it isn’t sure.\nAsks before it spends money.",
  User: "Likes answers in a few lines.\nKeeps Friday afternoons free.",
  Memory:
    "Bins go out on Tuesday evenings.\nPrefers short answers.\nThe car’s service is due in March.",
}

const ROUTINES = {
  Daily: [
    { name: "Morning brief", when: "Every day at 07:00" },
    { name: "Plan tomorrow", when: "Every day at 21:00" },
  ],
  Weekly: [{ name: "Bin day reminder", when: "Tuesdays at 19:30" }],
  Monthly: [{ name: "Backup check", when: "On the 15th at 22:00" }],
}

const VISITS = [
  { site: "energievergelijk.nl", why: "Compared energy contracts", when: "Today, 09:12" },
  { site: "thuisbezorgd.nl", why: "Looked up opening hours", when: "Yesterday, 18:40" },
  { site: "gemeente.nl", why: "Checked the bin calendar", when: "12 Dec" },
]

export function ProfileScreen({ start = "top", bot: given }: { start?: ProfileStart; bot?: Bot }) {
  const bot = given ?? BOTS[0]
  if (SETTINGS_STARTS.includes(start))
    return <SettingsPage start={start as SettingsStart} bot={bot} />
  return <ProfileBody start={start} bot={bot} />
}

function ProfileBody({ start, bot }: { start: ProfileStart; bot: Bot }) {
  const [tab, setTab] = useState<ProfileTab>(
    start === "upcoming"
      ? "upcoming"
      : start === "browser" || start === "nobrowser"
        ? "browser"
        : "profile",
  )
  const [renaming, setRenaming] = useState(start === "rename")
  const [draft, setDraft] = useState(bot.name)
  const [name, setName] = useState(bot.name)
  const [face, setFace] = useState(bot.face)
  const [sheet, setSheet] = useState<"" | "picture" | "advanced" | "file" | "delete">(
    start === "picture" || start === "advanced" || start === "file" || start === "delete"
      ? start
      : "",
  )
  const [mute, setMute] = useState(false)
  const [show, setShow] = useState(true)
  const [dictation, setDictation] = useState(true)
  const [toast, setToast] = useState("")
  const [edited, setEdited] = useState(false)
  const [file, setFile] = useState("Memory")
  const [leaving, setLeaving] = useState(false)
  // A saved face reaches the coin behind the sheet and the hub's colour.
  const shown: Bot = { ...bot, name, face }
  const scrollTo = start === "middle" || start === "bottom" ? start : undefined

  return (
    <HubScope
      bot={shown}
      className="relative flex size-full flex-col bg-background text-foreground"
    >
      <header className="flex h-14 shrink-0 items-center justify-between px-2">
        <button
          type="button"
          aria-label="Back"
          className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <ArrowLeftIcon className="size-5" />
        </button>
        <button
          type="button"
          aria-label={`More for ${name}`}
          className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <EllipsisIcon className="size-5" />
        </button>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <div className="mx-auto flex max-w-[560px] flex-col gap-5">
          {start === "outdated" && (
            <div className="flex flex-col gap-2">
              <Banner>Hermes’s plugin is out of date. Update it on its host.</Banner>
              <Banner tone="info">Hermes is polling, so replies may arrive late.</Banner>
            </div>
          )}
          {!scrollTo && (
            <>
              <ProfileTop
                bot={shown}
                renaming={renaming}
                draft={draft}
                onDraft={setDraft}
                onPicture={() => setSheet("picture")}
                onRename={() => {
                  setDraft(name)
                  setRenaming(true)
                }}
                onCancel={() => setRenaming(false)}
                onSave={() => {
                  setName(draft.trim() || name)
                  setRenaming(false)
                  setToast("Renamed")
                }}
              />
              <ProfileTabs tab={tab} upcoming={4} onTab={setTab} />
            </>
          )}
          {tab === "profile" && (
            <>
              {!scrollTo && (
                <>
                  <RightNow {...todayCounts()} />
                  <SettingsSection title="Its files">
                    <FileTiles files={FILES} onOpen={(t) => setFile(t)} />
                  </SettingsSection>
                  <SettingsSection title="Models">
                    <SettingsRow icon={CpuIcon} title="Thinks with" value="claude-sonnet" />
                    <SettingsRow icon={AudioLinesIcon} title="Hears with" value="whisper" />
                  </SettingsSection>
                </>
              )}
              {scrollTo !== "bottom" && (
                <>
                  <SettingsSection
                    title="What it can use"
                    note="Rows the host doesn’t offer aren’t listed"
                  >
                    <SettingsRow icon={SparklesIcon} title="Skills" value="12" />
                    <SettingsRow icon={WrenchIcon} title="Tools" value="18" />
                    <SettingsRow icon={GlobeIcon} title="Browser" sub="It may open web pages" />
                  </SettingsSection>
                  <SettingsSection title="Dictation">
                    <SettingsRow
                      icon={AudioLinesIcon}
                      title="Use Dictation"
                      sub="Speech turns into text on its host"
                      checked={dictation}
                      onCheckedChange={setDictation}
                    />
                  </SettingsSection>
                  <SettingsSection title="Providers">
                    <SettingsRow icon={KeyRoundIcon} title="Anthropic" value="Key ending 4f2a" />
                    <SettingsRow icon={KeyRoundIcon} title="OpenAI" value={NOT_SET} />
                  </SettingsSection>
                </>
              )}
              {scrollTo !== "middle" && (
                <>
                  <SettingsSection title="Notifications" aside="New">
                    <SettingsRow
                      icon={BellOffIcon}
                      title="Mute Hermes"
                      sub="No alerts until you turn this off"
                      checked={mute}
                      onCheckedChange={setMute}
                    />
                  </SettingsSection>
                  <SettingsSection title="Everything else" note="Also in Settings › Hosts">
                    <SettingsRow
                      icon={EyeIcon}
                      title="Show in Gots"
                      checked={show}
                      onCheckedChange={setShow}
                    />
                    <SettingsRow
                      icon={SlidersHorizontalIcon}
                      title="Advanced settings"
                      onClick={() => setSheet("advanced")}
                    />
                    <SettingsRow
                      icon={Trash2Icon}
                      title={`Delete ${name}`}
                      danger
                      onClick={() => setSheet("delete")}
                    />
                  </SettingsSection>
                </>
              )}
            </>
          )}
          {tab === "upcoming" && (
            <div className="flex flex-col gap-4">
              {Object.entries(ROUTINES).map(([group, items]) => (
                <SettingsSection key={group} title={group}>
                  {items.map((r) => (
                    <SettingsRow key={r.name} icon={CalendarIcon} title={r.name} value={r.when} />
                  ))}
                </SettingsSection>
              ))}
            </div>
          )}
          {tab === "browser" &&
            (start === "nobrowser" ? (
              <p className="py-12 text-center text-muted-foreground">
                {name}’s host can’t show a browser.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  className="h-12 rounded-full bg-(--hub) font-semibold whitespace-nowrap text-primary-foreground"
                >
                  Open Hermes’s browser
                </button>
                <SettingsSection title="Visits">
                  {VISITS.map((v) => (
                    <SettingsRow
                      key={v.site}
                      icon={GlobeIcon}
                      title={v.site}
                      sub={`${v.why} · ${v.when}`}
                    />
                  ))}
                </SettingsSection>
              </div>
            ))}
        </div>
      </main>
      {sheet === "picture" && (
        <BottomSheet
          label={`${name}’s face`}
          onClose={() => setSheet("")}
          className="max-h-[90dvh]"
        >
          <FaceMaker
            name={name}
            face={face}
            others={BOTS.filter((other) => other.id !== bot.id)}
            onCancel={() => setSheet("")}
            onSave={(next) => {
              setFace(next)
              setSheet("")
            }}
          />
        </BottomSheet>
      )}
      {sheet === "advanced" && (
        <BottomSheet label="Advanced settings" onClose={() => setSheet("")}>
          <SettingsSection title="Hermes">
            {CONFIG_TAB_IDS.map((one) => (
              <SettingsRow
                key={one}
                icon={one === "delegation" ? NetworkIcon : SlidersHorizontalIcon}
                title={CONFIG_TABS[one].title}
                sub={CONFIG_TABS[one].sub}
              />
            ))}
          </SettingsSection>
        </BottomSheet>
      )}
      {sheet === "file" && (
        <BottomSheet label={file} onClose={() => (edited ? setLeaving(true) : setSheet(""))}>
          <p className="px-1 pb-2 font-semibold">{file}</p>
          <textarea
            key={file}
            aria-label={file}
            defaultValue={FILE_TEXT[file]}
            onChange={() => setEdited(true)}
            className="min-h-48 w-full rounded-2xl bg-muted p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </BottomSheet>
      )}
      {leaving && (
        <AskOnce
          title="Discard changes?"
          body={`What you typed in ${file} isn’t saved.`}
          yes="Discard"
          no="Keep editing"
          onYes={() => {
            setLeaving(false)
            setEdited(false)
            setSheet("")
          }}
          onNo={() => setLeaving(false)}
        />
      )}
      {sheet === "delete" && (
        <AskOnce
          title={`Delete ${name}?`}
          body="Its files and routines on its Hermes host are deleted too. This can’t be undone."
          yes="Delete"
          no="Cancel"
          onYes={() => setSheet("")}
          onNo={() => setSheet("")}
        />
      )}
      {toast && <Toast>{toast}</Toast>}
    </HubScope>
  )
}

/**
 * One of the host's own settings pages over the profile: Delegation led by its subagent model, or
 * General for a searched pick and a key the host opens only when it starts.
 */
function SettingsPage({ start, bot }: { start: SettingsStart; bot: Bot }) {
  const general = start === "settingspick" || start === "settingsedit"
  const [block, setBlock] = useState(general ? GENERAL : DELEGATION)
  const title = general ? "General" : "Delegation"
  const read: HostSettingsRead =
    start === "settingsreading"
      ? { state: "reading" }
      : start === "settingsfailed"
        ? { state: "failed", said: "Couldn’t reach Hermes’s host." }
        : start === "settingsnone"
          ? { state: "none" }
          : { state: "read", block }
  return (
    <HubScope bot={bot} className="relative flex size-full flex-col bg-background text-foreground">
      <main className="min-h-0 flex-1 overflow-y-auto px-4">
        <ProfileFrame name={bot.name} back="Profile" title={title} onBack={() => undefined}>
          <HostSettingsView
            name={bot.name}
            title={title}
            read={read}
            opened={
              start === "settingspick"
                ? "timezone"
                : start === "settingsedit"
                  ? "max_concurrent_sessions"
                  : undefined
            }
            lead={
              !general && (
                <SettingsSection title="Subagents">
                  <SettingsRow icon={NetworkIcon} title="Subagent model" value="Same as Model" />
                </SettingsSection>
              )
            }
            onWrite={async (key, value) => {
              setBlock((now) => {
                const values = { ...now.values }
                if (value === null) delete values[key]
                else values[key] = value as GeneralSettings["values"][string]
                return { ...now, values }
              })
              return true
            }}
            onRetry={() => undefined}
          />
        </ProfileFrame>
      </main>
    </HubScope>
  )
}
