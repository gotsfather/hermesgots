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
  PencilIcon,
  PuzzleIcon,
  ShuffleIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  UserIcon,
  WrenchIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"

import { Banner } from "@/components/banner"
import { BOTS, type Bot } from "./bots"
import { CoinFace } from "./coin-face"
import type { CoinSpec } from "./coin"
import { HubScope } from "./hub-scope"
import {
  CoinMaker,
  FileTiles,
  ProfileTabs,
  ProfileTop,
  RightNow,
  SettingsRow,
  SettingsSection,
  type ProfileTab,
} from "./profile-parts"
import { BottomSheet } from "./sheets"
import { Toast } from "./phone-hub"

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
    hue: bot.hue,
    tone: bot.tone,
    glyph: bot.glyph,
    lobes: bot.lobes,
    phase: bot.phase,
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
  const shown: Bot = { ...bot, ...coin, name }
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
          aria-label="More for this bot"
          className="inline-flex size-11 items-center justify-center rounded-full hover:bg-accent"
        >
          <EllipsisIcon className="size-5" />
        </button>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <div className="mx-auto flex max-w-[560px] flex-col gap-5">
          {start === "outdated" && (
            <div className="flex flex-col gap-2">
              <Banner>
                Hermes’s plugin is out of date. Update it on the host to get new features.
              </Banner>
              <Banner tone="info">
                Hermes is polling instead of streaming, so replies may arrive a little late.
              </Banner>
            </div>
          )}
          {!scrollTo && (
            <>
              <div className="relative">
                <ProfileTop bot={shown} renaming={renaming} draft={draft} onDraft={setDraft} />
                {!renaming && (
                  <button
                    type="button"
                    aria-label="Change its picture"
                    onClick={() => setSheet("picture")}
                    className="absolute top-0 left-1/2 ml-6 inline-flex size-11 items-center justify-center rounded-full bg-background shadow ring-1 ring-border"
                  >
                    <PencilIcon className="size-4" />
                  </button>
                )}
                {renaming ? (
                  <div className="mt-3 flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRenaming(false)}
                      className="h-11 rounded-full bg-muted px-5 font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setName(draft.trim() || name)
                        setRenaming(false)
                        setToast("Renamed")
                      }}
                      className="h-11 rounded-full bg-(--hub) px-5 font-semibold text-(--hub-fg)"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setRenaming(true)}
                      className="h-11 rounded-full px-4 text-sm font-medium text-muted-foreground hover:bg-accent"
                    >
                      Rename
                    </button>
                  </div>
                )}
              </div>
              <ProfileTabs tab={tab} upcoming={4} onTab={setTab} />
            </>
          )}
          {tab === "profile" && (
            <>
              {!scrollTo && (
                <>
                  <RightNow waiting={1} working={2} later={3} />
                  <SettingsSection title="Its files">
                    <FileTiles files={FILES} />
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
                    note="A row the host hasn’t got stays hidden."
                  >
                    <SettingsRow icon={SparklesIcon} title="Skills" value="12" />
                    <SettingsRow icon={WrenchIcon} title="Tools" value="18" />
                    <SettingsRow icon={GlobeIcon} title="Browser" sub="It may open web pages" />
                  </SettingsSection>
                  <SettingsSection title="AI Dictation">
                    <SettingsRow
                      icon={AudioLinesIcon}
                      title="Use AI Dictation"
                      sub="Speech turns into text on its host"
                      checked={dictation}
                      onCheckedChange={setDictation}
                    />
                  </SettingsSection>
                  <SettingsSection title="Providers">
                    <SettingsRow icon={KeyRoundIcon} title="Anthropic" sub="Key ending 4f2a" />
                    <SettingsRow icon={KeyRoundIcon} title="OpenAI" sub="Not set" />
                  </SettingsSection>
                </>
              )}
              {scrollTo !== "middle" && (
                <>
                  <SettingsSection title="Notifications" aside="New">
                    <SettingsRow
                      icon={BellOffIcon}
                      title="Mute Hermes"
                      sub="Nothing from it until you turn this off"
                      checked={mute}
                      onCheckedChange={setMute}
                    />
                  </SettingsSection>
                  <SettingsSection
                    title="Everything else"
                    note="Show in Gots is the same switch Settings › Hosts has today."
                  >
                    <SettingsRow
                      icon={EyeIcon}
                      title="Show in Gots"
                      checked={show}
                      onCheckedChange={setShow}
                    />
                    <SettingsRow icon={SlidersHorizontalIcon} title="Advanced settings" />
                    <SettingsRow icon={Trash2Icon} title="Delete Hermes" danger />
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
                    <SettingsRow key={r.name} icon={CalendarIcon} title={r.name} sub={r.when} />
                  ))}
                </SettingsSection>
              ))}
            </div>
          )}
          {tab === "browser" &&
            (start === "nobrowser" ? (
              <p className="py-12 text-center text-muted-foreground">
                This bot’s host can’t show a browser.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  className="h-12 rounded-full bg-(--hub) font-semibold text-(--hub-fg)"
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
            <CoinFace coin={coin} size={64} label={name} />
            <CoinMaker coin={coin} onChange={setCoin} />
            <button
              type="button"
              onClick={() =>
                setCoin({ ...coin, glyph: (coin.glyph + 7) % 24, hue: (coin.hue + 97) % 360 })
              }
              className="inline-flex h-11 items-center gap-2 rounded-full bg-muted px-4 font-medium"
            >
              <ShuffleIcon className="size-4" aria-hidden /> Shuffle
            </button>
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
        <BottomSheet
          label="Memory"
          onClose={() => (edited ? setToast("Discard changes?") : setSheet(""))}
        >
          <p className="px-1 pb-2 font-semibold">Memory</p>
          <textarea
            aria-label="Memory"
            defaultValue={
              "Bins go out on Tuesday evenings.\nPrefers short answers.\nThe car’s service is due in March."
            }
            onChange={() => setEdited(true)}
            className="min-h-48 w-full rounded-2xl bg-muted p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </BottomSheet>
      )}
      {sheet === "delete" && <DeleteConfirm name={name} onClose={() => setSheet("")} />}
      {toast && <Toast>{toast}</Toast>}
    </HubScope>
  )
}

function DeleteConfirm({ name, onClose }: { name: string; onClose: () => void }): ReactNode {
  return (
    <div
      role="alertdialog"
      aria-label={`Delete ${name}?`}
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 p-6"
    >
      <div className="w-full max-w-[320px] rounded-3xl bg-popover p-5 text-popover-foreground shadow-xl">
        <p className="text-lg font-semibold">Delete {name}?</p>
        <p className="mt-1 text-sm text-muted-foreground">
          This removes the profile from its Hermes host, with its files and routines. It can’t be
          undone.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full px-4 font-medium hover:bg-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full bg-destructive/10 px-4 font-semibold text-destructive-ink hover:bg-destructive/20 dark:bg-destructive/20"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
