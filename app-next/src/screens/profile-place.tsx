/**
 * The bot profile with a real bot (`docs/specs/profile.md`): its face and name, Right now, its three
 * files, its models, notifications and delete, then the Upcoming and Browser tabs. Every control
 * stands on a route the bot's plugin advertises, and a row the host hasn't got stays hidden.
 *
 * What it can use opens its Gots pages (Skills, Tools, Browser and Providers), and Advanced settings
 * opens the Gots ntfy page and the host's own Hermes settings pages; each opens over the profile at
 * its own address. The Delegation page leads with
 * the model its subagents run on.
 */
import {
  AudioLinesIcon,
  BellRingIcon,
  BellOffIcon,
  BrainIcon,
  CpuIcon,
  GlobeIcon,
  HeartIcon,
  LifeBuoyIcon,
  LockIcon,
  NetworkIcon,
  PencilIcon,
  SlidersHorizontalIcon,
  TerminalIcon,
  Trash2Icon,
  UserIcon,
  Volume2Icon,
  type LucideIcon,
  KeyRoundIcon,
  SparklesIcon,
  WrenchIcon,
} from "lucide-react"
import { useEffect, useEffectEvent, useMemo, useState } from "react"
import { useLiveQuery } from "dexie-react-hooks"

import { readModels, type ModelMenu } from "@/chat-next/api"
import { Banner } from "@/components/banner"
import { BotCoin } from "@/components/bot-coin"
import type { Bot } from "@/components/bots"
import { FaceMaker } from "@/components/face-maker"
import { HostSettings } from "@/components/host-settings"
import { McpPage } from "@/components/mcp-page"
import { NtfyPage } from "@/components/ntfy-page"
import { WebBrowserPage } from "@/components/web-browser-page"
import { ProvidersPage } from "@/components/providers-page"
import { SkillsPage } from "@/components/skills-page"
import { ModelChooser } from "@/components/model-picker"
import { Presence } from "@/components/presence"
import { BrowserTab, FileSheet, ProfileFrame, Upcoming } from "@/components/profile-pages"
import {
  FileTiles,
  NOT_SET,
  ProfileTabs,
  ProfileTop,
  RightNow,
  SettingsRow,
  SettingsSection,
  type ProfileTab,
} from "@/components/profile-parts"
import { AskOnce, BottomSheet, SheetRow } from "@/components/sheets"
import { renameBot } from "@/lib/bots"
import { cronJobsOf } from "@/lib/cron-jobs"
import { db, deleteProfile, updateProfile, type ModelChoice, type Profile } from "@/lib/db"
import { READ_TIMEOUT_MS } from "@/lib/freshness"
import { isDefaultProfile, profileSlugOf } from "@/lib/hermes"
import {
  CONFIG_TAB_IDS,
  CONFIG_TABS,
  readConfig,
  writeConfig,
  type ConfigTab,
} from "@/lib/host-config"
import {
  NTFY_FEATURE,
  subpageFeature,
  subpageTitle,
  type ProfileSubpage,
} from "@/lib/profile-subpages"
import { LLM_PROVIDERS, providerRows } from "@/lib/llm-providers"
import { useProviders } from "@/lib/providers-host"
import { rowOn } from "@/lib/settings-values"
import { useRead } from "@/lib/use-read"
import { WEBBRIDGE_FEATURE } from "@/lib/webbridge"
import { MCP_FEATURES } from "@/lib/mcp-host"
import { SKILL_FEATURES } from "@/lib/skills-host"
import { loadCatalog, type Catalog } from "@/lib/model-catalog"
import { samePick } from "@/lib/model-pick"
import { usePluginInfo, type HostConnection } from "@/lib/plugin-info"
import { pluginOutdated } from "@/lib/plugin-version"
import {
  deleteHostProfile,
  readDelegation,
  readFallbacks,
  readProfileFiles,
  removeProfileFile,
  saveDelegation,
  saveFallbacks,
  setHostModel,
  writeProfileFile,
  type ProfileFile,
  type ProfileFileId,
} from "@/lib/profile-host"
import { editedWhen, words } from "@/lib/profile-words"
import { setBotMuted } from "@/lib/push"
import { removeHost } from "@/lib/registry"
import { tell } from "@/lib/tell"

/** The host key Dictation's switch writes. */
const DICTATION_KEY = "stt.enabled"
/** The model chooser's heading for each row that opens it. */
const CHOOSER_TITLES = {
  model: "Model",
  fallback: "Fallback model",
  subagent: "Subagent model",
} as const

/** Each Hermes settings page's icon in Advanced settings. */
const PAGE_ICONS: Record<ConfigTab, LucideIcon> = {
  general: SlidersHorizontalIcon,
  terminal: TerminalIcon,
  delegation: NetworkIcon,
  browser: GlobeIcon,
  tts: Volume2Icon,
  stt: AudioLinesIcon,
  vault: LockIcon,
}

/** The three files, as the profile names them and in its order. */
const FILES: { id: ProfileFileId; title: string; icon: LucideIcon }[] = [
  { id: "soul", title: "Soul", icon: HeartIcon },
  { id: "user", title: "User", icon: UserIcon },
  { id: "memory", title: "Memory", icon: BrainIcon },
]

type Sheet =
  | { kind: "more" }
  | { kind: "picture" }
  | { kind: "file"; id: string }
  | { kind: "model" }
  | { kind: "fallback" }
  | { kind: "subagent" }
  | { kind: "delete" }
  | { kind: "advanced" }

export interface ProfilePlaceOptions {
  /** Whether the profile is the page shown: the hook stays mounted, and reads only then. */
  onScreen: boolean
  tab: ProfileTab
  /** The same counts as Threads' Today view, so the tiles agree with it. */
  counts: { waiting: number; working: number; later: number }
  /** The host's cron jobs as Threads last read them; undefined until the first answer. */
  jobs: unknown[] | undefined
  onTab: (tab: ProfileTab) => void
  /** The page open over the profile: Skills, or a Hermes settings page from Advanced settings. */
  settings?: ProfileSubpage
  /** Opens one of those pages, or leaves it for the profile. */
  onSettings: (page: ProfileSubpage | undefined) => void
  onBack: () => void
  onThreads: () => void
  /** Moves to another bot before this one is deleted. */
  onLeave: (next: Bot) => Promise<void> | void
}

/** The profile's page, and the sheets it draws over the whole hub. */
export function useProfilePlace(bot: Bot, bots: Bot[], options: ProfilePlaceOptions) {
  const { onScreen, tab, counts, jobs, onTab, onBack, onThreads, onLeave } = options
  const { settings, onSettings } = options
  const profile = useLiveQuery(() => db.profiles.get(bot.id), [bot.id])
  const baseUrl = onScreen ? profile?.baseUrl : undefined
  const apiKey = onScreen ? profile?.apiKey : undefined
  const host = useMemo<HostConnection | undefined>(
    () => (baseUrl !== undefined && apiKey !== undefined ? { baseUrl, apiKey } : undefined),
    [baseUrl, apiKey],
  )
  const info = usePluginInfo(host)
  const has = (feature: string) => Boolean(info?.features.includes(feature))
  const [sheet, setSheet] = useState<Sheet>()
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)

  const files = useHostRead(
    host,
    has("profile_files"),
    (h, signal) => readProfileFiles(h, signal),
    `files:${bot.id}`,
  )
  const [savedFiles, setSavedFiles] = useState<{ key: string; files: ProfileFile[] }>()
  const shownFiles = savedFiles?.key === bot.id ? savedFiles.files : files.value
  const models = useModels(host, has("host_model"))
  const fallbacks = useHostRead(
    host,
    has("fallbacks"),
    (h, signal) => readFallbacks(h, signal),
    `fallbacks:${bot.id}`,
  )
  const [chain, setChain] = useState<{ key: string; picks: ModelChoice[] }>()
  const shownChain = chain?.key === bot.id ? chain.picks : fallbacks.value
  // The Delegation page leads with the model its subagents run on, which the host keeps apart from
  // the page's own keys; picking one needs the host's model menu, so both routes must be there.
  const subagentOffered = settings === "delegation" && has("delegation_model") && has("host_model")
  const delegation = useHostRead(
    host,
    subagentOffered,
    (h, signal) => readDelegation(h, signal),
    `delegation:${bot.id}`,
  )
  const [subagent, setSubagent] = useState<{ key: string; pick?: ModelChoice }>()
  const shownSubagent =
    subagent?.key === bot.id ? { pick: subagent.pick, custom: false } : delegation.value

  const pickSubagent = async (pick: ModelChoice | undefined) => {
    setSheet(undefined)
    if (!host || !shownSubagent) return
    const same = pick ? samePick(pick, shownSubagent.pick) : !shownSubagent.pick
    if (same && !shownSubagent.custom) return
    try {
      const saved = await saveDelegation(host, pick)
      setSubagent({ key: bot.id, pick: saved })
      tell(saved ? `Subagents run on ${saved.model}` : `Subagents run on ${name}’s model`)
    } catch (error) {
      tell.error(words(error, "Couldn’t change the subagent model."))
    }
  }

  const routines = useMemo(() => cronJobsOf({ jobs: jobs ?? [] }).filter((j) => j.enabled), [jobs])
  const outdated = pluginOutdated(profile?.pluginVersion)
  const name = bot.name
  const others = bots.filter((b) => b.id !== bot.id)
  // Unlinking a host removes every bot it linked, so the hub can only move to a bot on another host.
  const hostOf = useLiveQuery(
    async () => new Map((await db.profiles.toArray()).map((one) => [one.id, one.hostId])),
    [],
  )
  const deleting = deleteWords(profile, has("profiles_delete"))
  const stays =
    deleting?.kind === "unlink"
      ? others.filter((b) => hostOf && hostOf.get(b.id) !== profile?.hostId)
      : others

  const startRename = () => {
    setSheet(undefined)
    setDraft(name)
    setRenaming(true)
  }
  const saveName = async () => {
    const next = draft.trim()
    if (!profile || busy) return
    if (!next || next === name) {
      setRenaming(false)
      tell(next ? `It’s already called ${name}.` : "A bot needs a name.")
      return
    }
    setBusy(true)
    try {
      await renameBot(profile, next)
      setRenaming(false)
      tell("Renamed")
    } catch (error) {
      tell.error(words(error, "Couldn’t rename it."))
    } finally {
      setBusy(false)
    }
  }

  const pickModel = async (pick: ModelChoice | undefined) => {
    setSheet(undefined)
    if (!host || !pick || samePick(pick, models.own)) return
    try {
      await setHostModel(host, pick)
      models.reread()
      tell(`${name} now runs on ${pick.model}`)
    } catch (error) {
      tell.error(words(error, "Couldn’t change its model."))
    }
  }
  const pickFallback = async (pick: ModelChoice | undefined) => {
    setSheet(undefined)
    // A chain not read yet is unknown, never empty: nothing is sent in its place.
    if (!host || !shownChain) return
    const now = shownChain
    // The row is the first fallback: a pick takes its place and the rest stay after it; none clears
    // the chain, so the bot then runs on its own model alone, as the row said.
    const next = pick ? [pick, ...now.slice(1).filter((one) => !samePick(one, pick))] : []
    if (pick && samePick(pick, now[0])) return
    try {
      setChain({ key: bot.id, picks: await saveFallbacks(host, next) })
      tell(pick ? `It falls back to ${pick.model}` : "No fallback model")
    } catch (error) {
      tell.error(words(error, "Couldn’t change its fallback model."))
    }
  }

  const providers = useProviders(host, name, has(LLM_PROVIDERS) && !settings)
  // Dictation's switch is the host's own `stt.enabled`, read from its Speech-to-text tab.
  const hearing = has(CONFIG_TABS.stt.feature) && !settings && host
  const stt = useRead(
    (signal) =>
      hearing ? readConfig(host, "stt", signal) : new Promise<undefined>(() => undefined),
    `Couldn’t read ${name}’s dictation.`,
    hearing ? `${host.baseUrl}\n${host.apiKey}` : "",
  )
  const sttBlock = stt.read.state === "read" ? stt.read.value : undefined
  const hears = sttBlock?.fields.some((f) => f.key === DICTATION_KEY) ? sttBlock : undefined
  const [hearSaving, setHearSaving] = useState(false)
  const setHearing = async (on: boolean) => {
    if (!host) return
    setHearSaving(true)
    try {
      stt.keep(await writeConfig(host, "stt", DICTATION_KEY, on))
    } catch (error) {
      tell.error(words(error, "Couldn’t change dictation."))
    } finally {
      setHearSaving(false)
    }
  }
  const keyed =
    providers.read.state === "read" ? providerRows(providers.read.value).filter((r) => r.value) : []

  // The host's own settings pages, as many as its plugin carries.
  const pages = CONFIG_TAB_IDS.filter((one) => has(CONFIG_TABS[one].feature))
  const ntfy = has(NTFY_FEATURE)
  const advanced = pages.length > 0 || ntfy
  const remove = async () => {
    setSheet(undefined)
    if (!profile || !host || !deleting) return
    const next = stays[0]
    if (!next) return
    try {
      if (deleting.kind === "host") await deleteHostProfile(host, profileSlugOf(profile))
      // The hub moves first, so it never shows a bot that's gone.
      await onLeave(next)
      if (deleting.kind === "unlink") await removeHost(profile.hostId!)
      else await deleteProfile(profile.id)
      tell(`Deleted ${name}`)
    } catch (error) {
      tell.error(words(error, "Couldn’t delete it."))
    }
  }

  const fileOpen = sheet?.kind === "file" ? FILES.find((f) => f.id === sheet.id) : undefined
  const fileHeld = fileOpen ? shownFiles?.find((f) => f.id === fileOpen.id) : undefined

  const page = settings && host && has(subpageFeature(settings)) ? settings : undefined
  const body = page ? (
    <ProfileFrame
      name={name}
      back="Profile"
      title={subpageTitle(page)}
      onBack={() => onSettings(undefined)}
    >
      {page === "skills" ? (
        <SkillsPage key={bot.id} name={name} host={host!} has={has} />
      ) : page === "tools" ? (
        <McpPage key={bot.id} name={name} host={host!} has={has} />
      ) : page === "webBrowser" ? (
        <WebBrowserPage key={bot.id} name={name} host={host!} />
      ) : page === "providers" ? (
        <ProvidersPage key={bot.id} name={name} host={host!} />
      ) : page === "ntfy" ? (
        profile && <NtfyPage key={bot.id} name={name} profile={profile} />
      ) : (
        <HostSettings
          key={`${bot.id}:${page}`}
          name={name}
          host={host!}
          tab={page}
          lead={
            page === "delegation" &&
            subagentOffered && (
              <SettingsSection title="Subagents">
                <SettingsRow
                  icon={NetworkIcon}
                  title="Subagent model"
                  value={subagentWords(shownSubagent, delegation.failed)}
                  disabled={!shownSubagent || models.menu === null}
                  onClick={() => setSheet({ kind: "subagent" })}
                />
              </SettingsSection>
            )
          }
        />
      )}
    </ProfileFrame>
  ) : (
    <ProfileFrame name={name} onBack={onBack} onMore={() => setSheet({ kind: "more" })}>
      {outdated && <Banner>{name}’s plugin is out of date. Update it on its host.</Banner>}
      <ProfileTop
        bot={bot}
        renaming={renaming}
        draft={draft}
        onDraft={setDraft}
        onPicture={() => setSheet({ kind: "picture" })}
        onRename={has("profiles_rename") ? startRename : undefined}
        onSave={() => void saveName()}
        onCancel={() => setRenaming(false)}
      />
      <ProfileTabs tab={tab} upcoming={routines.length || undefined} onTab={onTab} />
      {tab === "profile" && (
        <>
          <RightNow {...counts} onOpen={onThreads} />
          {has("profile_files") && (
            <SettingsSection title="Its files">
              {files.failed && !shownFiles ? (
                <p className="px-4 py-5 text-sm text-muted-foreground">
                  {name}’s host didn’t send its files.
                </p>
              ) : (
                <FileTiles
                  disabled={!shownFiles}
                  files={FILES.map(({ id, title, icon }) => {
                    const file = shownFiles?.find((f) => f.id === id)
                    return {
                      title,
                      // The file's own name on the host, for the tile's spoken name.
                      sub: file?.path || title,
                      icon,
                      when: shownFiles ? editedWhen(file) : "…",
                    }
                  })}
                  onOpen={(title) => {
                    const file = FILES.find((f) => f.title === title)
                    if (file && shownFiles) setSheet({ kind: "file", id: file.id })
                  }}
                />
              )}
            </SettingsSection>
          )}
          {(has("host_model") || has("fallbacks")) && (
            <SettingsSection title="Models">
              {has("host_model") && (
                <SettingsRow
                  icon={CpuIcon}
                  title="Model"
                  value={models.menu === null ? "Couldn’t read it" : (models.menu?.model ?? " ")}
                  onClick={() => setSheet({ kind: "model" })}
                />
              )}
              {has("fallbacks") && (
                <SettingsRow
                  icon={LifeBuoyIcon}
                  title="Fallback model"
                  value={chainWords(shownChain, fallbacks.failed)}
                  disabled={!shownChain}
                  onClick={() => setSheet({ kind: "fallback" })}
                />
              )}
            </SettingsSection>
          )}
          {(has(SKILL_FEATURES.list) || has(MCP_FEATURES.list) || has(WEBBRIDGE_FEATURE)) && (
            <SettingsSection title="What it can use">
              {has(SKILL_FEATURES.list) && (
                <SettingsRow
                  icon={SparklesIcon}
                  title="Skills"
                  onClick={() => onSettings("skills")}
                />
              )}
              {has(MCP_FEATURES.list) && (
                <SettingsRow
                  icon={WrenchIcon}
                  title="Tools"
                  sub="From its MCP servers"
                  onClick={() => onSettings("tools")}
                />
              )}
              {has(WEBBRIDGE_FEATURE) && (
                <SettingsRow
                  icon={GlobeIcon}
                  title="Browser"
                  sub="It may open web pages"
                  onClick={() => onSettings("webBrowser")}
                />
              )}
            </SettingsSection>
          )}
          {hears && (
            <SettingsSection title="Dictation">
              <SettingsRow
                icon={AudioLinesIcon}
                title="Use Dictation"
                sub="Speech turns into text on its host"
                checked={rowOn(hears, DICTATION_KEY)}
                disabled={hearSaving}
                onCheckedChange={(on) => void setHearing(on)}
              />
            </SettingsSection>
          )}
          {has(LLM_PROVIDERS) && (
            <SettingsSection title="Providers">
              {keyed.map((one) => (
                <SettingsRow
                  key={one.target}
                  icon={KeyRoundIcon}
                  title={one.title}
                  value={`Key ${one.value}`}
                  onClick={() => onSettings("providers")}
                />
              ))}
              <SettingsRow
                icon={KeyRoundIcon}
                title={keyed.length ? "Every provider" : "Add a key"}
                sub={providers.read.state === "failed" ? "Couldn’t read its keys" : undefined}
                onClick={() => onSettings("providers")}
              />
            </SettingsSection>
          )}
          <SettingsSection title="Notifications">
            <SettingsRow
              icon={BellOffIcon}
              title={`Mute ${name}`}
              sub="No alerts until you turn this off"
              checked={Boolean(profile?.muted)}
              onCheckedChange={(on) => void setBotMuted(bot.id, on)}
            />
          </SettingsSection>
          {(deleting || advanced) && (
            <SettingsSection title="Everything else">
              {advanced && (
                <SettingsRow
                  icon={SlidersHorizontalIcon}
                  title="Advanced settings"
                  onClick={() => setSheet({ kind: "advanced" })}
                />
              )}
              {deleting && (
                <SettingsRow
                  icon={Trash2Icon}
                  title={`Delete ${name}`}
                  sub={
                    stays.length
                      ? undefined
                      : others.length
                        ? "All your bots are on this host"
                        : "It’s your only bot"
                  }
                  danger
                  disabled={!stays.length}
                  onClick={() => setSheet({ kind: "delete" })}
                />
              )}
            </SettingsSection>
          )}
        </>
      )}
      {tab === "upcoming" && <Upcoming name={name} jobs={jobs} />}
      {tab === "browser" && <BrowserTab name={name} host={host} info={info} has={has} />}
    </ProfileFrame>
  )

  const close = () => setSheet(undefined)
  const over = (
    <>
      <Presence>
        {sheet?.kind === "more" && (
          <BottomSheet label={`More for ${name}`} onClose={close}>
            {has("profiles_rename") && (
              <SheetRow icon={PencilIcon} title="Rename" onClick={startRename} />
            )}
            <SheetRow
              icon={BellOffIcon}
              title={profile?.muted ? "Unmute notifications" : "Mute notifications"}
              onClick={() => {
                close()
                void setBotMuted(bot.id, !profile?.muted)
                tell(profile?.muted ? `${name} can alert you again` : `${name} is muted`)
              }}
            />
          </BottomSheet>
        )}
      </Presence>
      <Presence>
        {sheet?.kind === "picture" && (
          <BottomSheet label={`${name}’s face`} onClose={close} className="max-h-[90dvh]">
            <FaceMaker
              name={name}
              face={bot.face}
              others={others}
              onCancel={close}
              onSave={(face) => {
                close()
                void updateProfile(bot.id, { face })
              }}
            />
          </BottomSheet>
        )}
      </Presence>
      <Presence>
        {fileOpen && host && (
          <FileSheet
            key={fileOpen.id}
            title={fileOpen.title}
            file={fileHeld}
            onClose={close}
            onSave={async (text) => {
              const next = await writeProfileFile(host, fileOpen.id, text)
              setSavedFiles({ key: bot.id, files: next })
            }}
            onRemove={async () => {
              const next = await removeProfileFile(host, fileOpen.id)
              setSavedFiles({ key: bot.id, files: next })
              close()
            }}
          />
        )}
      </Presence>
      <Presence>
        {(sheet?.kind === "model" || sheet?.kind === "fallback" || sheet?.kind === "subagent") && (
          <BottomSheet
            label={CHOOSER_TITLES[sheet.kind]}
            onClose={close}
            className="h-[min(640px,85dvh)]"
          >
            <ModelChooser
              botName={name}
              face={<BotCoin face={bot.face} label={name} size={32} still />}
              title={CHOOSER_TITLES[sheet.kind]}
              none={
                sheet.kind === "model"
                  ? null
                  : sheet.kind === "fallback"
                    ? { title: "No fallback", line: `Only ${name}’s own model` }
                    : { title: "Same as Model", line: `Subagents run on ${name}’s own model` }
              }
              menu={models.menu}
              catalog={models.catalog}
              recent={
                sheet.kind === "model"
                  ? [...(models.own ? [models.own] : []), ...(shownChain ?? [])]
                  : sheet.kind === "fallback"
                    ? [...(shownChain ?? [])]
                    : [...(models.own ? [models.own] : []), ...(shownChain ?? [])]
              }
              chosen={
                sheet.kind === "model"
                  ? models.own
                  : sheet.kind === "fallback"
                    ? shownChain?.[0]
                    : shownSubagent?.pick
              }
              onPick={(pick) =>
                void (sheet.kind === "model"
                  ? pickModel(pick)
                  : sheet.kind === "fallback"
                    ? pickFallback(pick)
                    : pickSubagent(pick))
              }
              onRefresh={models.refresh}
              onClose={close}
            />
          </BottomSheet>
        )}
      </Presence>
      <Presence>
        {sheet?.kind === "advanced" && (
          <BottomSheet label="Advanced settings" onClose={close}>
            <p className="px-2 pb-1 font-semibold">Advanced settings</p>
            {ntfy && (
              <>
                <p className="px-2 text-sm text-muted-foreground">Gots</p>
                <SheetRow
                  icon={BellRingIcon}
                  title="ntfy"
                  sub="Where it publishes for phones on ntfy"
                  onClick={() => {
                    close()
                    onSettings("ntfy")
                  }}
                />
              </>
            )}
            {pages.length > 0 && <p className="px-2 text-sm text-muted-foreground">Hermes</p>}
            {pages.map((one) => (
              <SheetRow
                key={one}
                icon={PAGE_ICONS[one]}
                title={CONFIG_TABS[one].title}
                sub={CONFIG_TABS[one].sub}
                onClick={() => {
                  close()
                  onSettings(one)
                }}
              />
            ))}
          </BottomSheet>
        )}
      </Presence>
      <Presence>
        {sheet?.kind === "delete" && deleting && (
          <AskOnce
            title={`Delete ${name}?`}
            body={deleting.body}
            yes="Delete"
            no="Cancel"
            onYes={() => void remove()}
            onNo={close}
          />
        )}
      </Presence>
    </>
  )
  return { body, over }
}

/** What deleting the bot does, as today's confirm says it, or nothing where it can't be deleted. */
function deleteWords(profile: Profile | undefined, hostDeletes: boolean) {
  if (!profile) return undefined
  if (hostDeletes && !isDefaultProfile(profile))
    return {
      kind: "host" as const,
      body: "Deletes this profile and its data on your Hermes host. This can’t be undone.",
    }
  if (profile.hostId)
    return {
      kind: "unlink" as const,
      body: "Its host unlinks, and the bots it linked. Chats stay on your server.",
    }
  return { kind: "local" as const, body: "Its chats go too. Its sessions on your server stay." }
}

/** A read of the host's, asked once per bot while its feature is offered. */
function useHostRead<T>(
  host: HostConnection | undefined,
  offered: boolean,
  read: (host: HostConnection, signal: AbortSignal) => Promise<T>,
  key: string,
) {
  const [held, setHeld] = useState<{ key: string; value?: T; failed?: boolean }>()
  // The read is the caller's inline function; the bot and its host are what it asks of.
  const ask = useEffectEvent((h: HostConnection, signal: AbortSignal) => read(h, signal))
  useEffect(() => {
    if (!host || !offered) return
    const controller = new AbortController()
    ask(host, AbortSignal.any([controller.signal, AbortSignal.timeout(READ_TIMEOUT_MS)])).then(
      (value) => !controller.signal.aborted && setHeld({ key, value }),
      () => !controller.signal.aborted && setHeld({ key, failed: true }),
    )
    return () => controller.abort()
  }, [host, offered, key])
  const mine = held?.key === key ? held : undefined
  return { value: mine?.value, failed: Boolean(mine?.failed) }
}

/** The host's model menu and models.dev's catalog, read again after a change. */
function useModels(host: HostConnection | undefined, offered: boolean) {
  const [menu, setMenu] = useState<{ key: string; menu: ModelMenu | null }>()
  const [catalog, setCatalog] = useState<Catalog>()
  const [round, setRound] = useState({ n: 0, refresh: false })
  const server = host?.baseUrl
  const apiKey = host?.apiKey
  const key = `${server}\n${apiKey}`
  useEffect(() => {
    if (!offered || server === undefined || apiKey === undefined) return
    const controller = new AbortController()
    readModels({ server, key: apiKey }, { refresh: round.refresh, signal: controller.signal }).then(
      (answer) =>
        !controller.signal.aborted && setMenu({ key: `${server}\n${apiKey}`, menu: answer }),
      () => !controller.signal.aborted && setMenu({ key: `${server}\n${apiKey}`, menu: null }),
    )
    return () => controller.abort()
  }, [offered, server, apiKey, round])
  useEffect(() => {
    if (!offered) return
    let gone = false
    void loadCatalog().then((read) => !gone && setCatalog(read))
    return () => {
      gone = true
    }
  }, [offered])
  const shown = menu?.key === key ? menu.menu : undefined
  const own: ModelChoice | undefined =
    shown?.model && shown.provider ? { provider: shown.provider, model: shown.model } : undefined
  return {
    menu: shown,
    own,
    catalog,
    reread: () => setRound((r) => ({ n: r.n + 1, refresh: false })),
    refresh: () => setRound((r) => ({ n: r.n + 1, refresh: true })),
  }
}

/** The Subagent model row's value: its pick, an endpoint only the config file shows, or the bot's own. */
function subagentWords(held: { pick?: ModelChoice; custom: boolean } | undefined, failed: boolean) {
  if (!held) return failed ? "Couldn’t read it" : " "
  if (held.custom) return "Custom endpoint"
  return held.pick?.model ?? "Same as Model"
}

/** The Fallback model row's value: the first of the chain, and how many more stand behind it. */
function chainWords(chain: ModelChoice[] | undefined, failed: boolean) {
  if (!chain) return failed ? "Couldn’t read it" : " "
  if (!chain.length) return NOT_SET
  return chain.length > 1 ? `${chain[0].model}, and ${chain.length - 1} more` : chain[0].model
}
