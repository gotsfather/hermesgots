/**
 * The bot profile, as Detail 4 draws it: face and name, its three files, models, what it can use,
 * how it reaches you and everything else the app already offers. Three labelled tabs replace
 * today's five icons; Threads and Approvals move to the Threads place. Rows, titles and sentences
 * are today's, so only the frames tagged New in the app change what the app does.
 */
import {
  ArrowLeftIcon,
  AudioLinesIcon,
  BellIcon,
  BellOffIcon,
  BrainIcon,
  CalendarIcon,
  CodeXmlIcon,
  CpuIcon,
  EllipsisIcon,
  EyeIcon,
  GlobeIcon,
  HeartIcon,
  KeyRoundIcon,
  PuzzleIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  UserIcon,
  WrenchIcon,
} from "lucide-react"
import { useState } from "react"

import { Banner } from "@/components/banner"
import { BOTS, type Bot } from "./bots"
import { GlyphCoin } from "./coin-face"
import type { CoinSpec } from "./coin"
import { HubScope } from "./hub-scope"
import {
  CoinMaker,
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

const ADVANCED = {
  Gots: [
    { title: "Appearance", sub: "Face, name and colour", icon: EyeIcon },
    { title: "Notifications", sub: "What reaches you and when", icon: BellIcon },
    { title: "Coding", sub: "Shown with the Developer switch on", icon: CodeXmlIcon },
  ],
  Hermes: [
    {
      title: "Model settings",
      sub: "Reasoning, temperature and limits",
      icon: SlidersHorizontalIcon,
    },
    { title: "Tools", sub: "Which tools it may call", icon: WrenchIcon },
    { title: "Plugins", sub: "Installed on its host", icon: PuzzleIcon },
  ],
}

export function ProfileScreen({ start = "top", bot: given }: { start?: ProfileStart; bot?: Bot }) {
  const bot = given ?? BOTS[0]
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
  const [coin, setCoin] = useState<CoinSpec>({
    hue: bot.face.hue,
    tone: bot.face.tone === "light" ? 1 : 0,
    glyph: 0,
    lobes: bot.face.lobes,
    phase: bot.face.turn,
  })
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
  // The coin maker's edits reach the face behind the sheet and the hub's colour.
  const shown: Bot = {
    ...bot,
    name,
    face: {
      ...bot.face,
      hue: coin.hue,
      tone: coin.tone === 1 ? "light" : "solid",
      lobes: coin.lobes,
      turn: coin.phase,
    },
  }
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
        <BottomSheet label="Its picture" onClose={() => setSheet("")}>
          <div className="flex flex-col items-center gap-3">
            <GlyphCoin coin={coin} size={64} label={name} />
            <CoinMaker coin={coin} onChange={setCoin} />
          </div>
        </BottomSheet>
      )}
      {sheet === "advanced" && (
        <BottomSheet label="Advanced settings" onClose={() => setSheet("")}>
          {Object.entries(ADVANCED).map(([group, rows]) => (
            <SettingsSection key={group} title={group}>
              {rows.map((r) => (
                <SettingsRow key={r.title} icon={r.icon} title={r.title} sub={r.sub} />
              ))}
            </SettingsSection>
          ))}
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
