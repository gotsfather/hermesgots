import { useState } from "react"
import { CheckIcon, PlusIcon, XIcon } from "lucide-react"
import { useNavigate } from "react-router"

import { Banner, Retry } from "@/components/banner"
import { useDeveloper } from "@/components/developer-only"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import {
  fieldInputClass,
  fieldLabelClass,
  Group,
  ModelPick,
  PickSurface,
  SwitchRow,
  useHeaderAction,
  ValueRow,
} from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { botSubPath, type BotSub } from "@/lib/bot-subs"
import { updateProfile, type Profile } from "@/lib/db"
import { useSpeech } from "@/lib/host-speech"
import { HEADER_BUTTON } from "@/lib/layout"
import { useWide } from "@/lib/media"
import { botModel, fullModel, useModelInfo } from "@/lib/model-info"
import { usePopupForm } from "@/lib/popup-form"
import {
  CLEANUP_LEVEL_ROWS,
  levelName,
  type CleanupLevel,
  type SpeechSettings,
} from "@/lib/speech"
import { plural } from "@/lib/tools"
import { cn } from "@/lib/utils"
import { MAX_WORD, addWord, cleanWord, readVocabulary, removeWord } from "@/lib/vocabulary"

/**
 * A bot's AI Dictation page: the settings its host's `stt` tab cannot hold, because they are not
 * `config.yaml` keys — the words its speech leans towards, the model that tidies a finished take and
 * the level it is tidied at (ADR 0063, ADR 0234). Every row is a value that opens its pick or its
 * drill-in (ADR 0055); the host's own keys stay on Speech-to-text's tab.
 *
 * The cleanup rows are drawn once the host answers `GET speech` — this device's cached answer at
 * first, muted and untappable until a fresh one lands, as every speech screen draws it (ADR 0132).
 * The vocabulary is the bot's own record, so it is drawn whether the host has answered or not.
 */
export function DictationSettingsTab({
  profile,
  sub,
}: {
  profile: Profile
  sub?: BotSub
}) {
  const speech = useSpeech(profile)
  const settings = speech.supported ? speech.settings : undefined
  // Nothing fresh has landed: what the cleanup rows hold is this device's older copy, so nothing is
  // written from it.
  const muted = speech.stale
  const words = readVocabulary(profile.vocabulary)
  const info = useModelInfo(profile)
  const own = botModel(profile, info)
  const developer = useDeveloper()
  const [pick, setPick] = useState<"cleanup" | "level">()

  // A detail takes the page's place at either width: below 1024px the route pushed it, and from
  // 1024px it is the pane the page would have drawn in.
  if (sub?.id === "vocabulary") return <VocabularyPage profile={profile} words={words} />

  // A bot this device has never read draws a loader where the rows would be, rather than a page of
  // blank space while the host answers.
  if (speech.loading)
    return (
      <div className="flex flex-col gap-4" data-bot-dictation-settings>
        <div className="flex items-center justify-center py-16" data-speech-loading>
          <Spinner className="size-6 text-primary" />
        </div>
      </div>
    )

  return (
    <div className="flex flex-col gap-4" data-bot-dictation-settings>
      {speech.readProblem && (
        <Banner tone="error" action={speech.retry && <Retry onRetry={speech.retry} />}>
          {speech.readProblem}
        </Banner>
      )}
      {/* A write's refusal has nothing a retry could re-run, so it draws no control. */}
      {speech.problem && <Banner tone="error">{speech.problem}</Banner>}

      <Group>
        <VocabularyRow profile={profile} words={words} />
      </Group>

      {settings && (
        <CleanupSection
          settings={settings}
          saving={speech.saving}
          muted={muted}
          levels={speech.levels}
          hearing={speech.hearing}
          developer={Boolean(developer)}
          onLevel={() => setPick("level")}
          onHearing={(sent) => (speech.saving ? undefined : void speech.setHearing(sent))}
          onPick={() => setPick("cleanup")}
        />
      )}

      {settings && (
        <PickSurface
          open={pick === "level"}
          onOpenChange={(open) => !open && setPick(undefined)}
          title="Cleanup level"
        >
          <LevelPick
            level={settings.cleanup.level}
            saving={speech.saving}
            onPick={(level) => {
              if (!speech.saving) void speech.chooseLevel(level)
              setPick(undefined)
            }}
          />
        </PickSurface>
      )}

      {settings && (
        <ModelPick
          open={pick === "cleanup"}
          title="Cleanup model"
          profile={profile}
          choice={settings.cleanup.model ?? undefined}
          fallback={{ label: "Default", model: own?.model }}
          onPick={(next) => (speech.saving ? undefined : void speech.chooseCleanup(next ?? null))}
          onClose={() => setPick(undefined)}
        />
      )}
    </div>
  )
}

/** The words this bot's speech leans towards: a drill-in list, one row of the page. */
function VocabularyRow({ profile, words }: { profile: Profile; words: string[] }) {
  const navigate = useNavigate()
  return (
    <ValueRow
      title="Vocabulary"
      purpose="The words this bot's speech leans towards"
      value={words.length ? plural(words.length, "word", "words") : ""}
      onClick={() => navigate(botSubPath(profile.id, "dictation-settings", "vocabulary"))}
      data-setting="vocabulary"
    />
  )
}

/** The cleanup model's row: its value, or why this host won't let Gots pick it. */
function CleanupRow({
  settings,
  shut,
  onClick,
}: {
  settings: SpeechSettings | undefined
  /** The card's rows are shut: a write is out, the page is stale, or cleanup cannot run here. */
  shut: boolean
  onClick: () => void
}) {
  const pick = settings?.cleanup.model
  // A host that won't say which model tidies a take can't be offered the pick, and one that never
  // answered the read at all is drawn the same way: disabled, with whatever it said.
  if (!settings?.cleanup.allowed)
    return (
      <ValueRow
        title="Cleanup model"
        purpose={settings?.cleanup.reason ?? "This host doesn't let Gots pick the model."}
        value="Default"
        muted
        disabled
        data-setting="cleanup-model"
      />
    )
  return (
    <ValueRow
      title="Cleanup model"
      purpose="The model that tidies a take's finished words"
      value={pick ? fullModel(pick) : "Default"}
      muted={shut}
      disabled={shut}
      onClick={onClick}
      data-setting="cleanup-model"
    />
  )
}

/**
 * The cleanup's two cards: the model that tidies a take, and the level it is tidied at with — for a
 * Developer — the Hearing prompt its decode is given.
 */
function CleanupSection({
  settings,
  saving,
  muted,
  levels,
  hearing,
  developer,
  onLevel,
  onHearing,
  onPick,
}: {
  settings: SpeechSettings
  saving: boolean
  muted: boolean
  levels: boolean
  hearing: boolean
  developer: boolean
  onLevel: () => void
  onHearing: (sent: boolean) => void
  onPick: () => void
}) {
  // The take leaves the host: Cleanup never runs on one a vendor transcribed (ADR 0082). A host that
  // carries no level keeps the page it had: the rule is drawn by the build that knows it, and one
  // that can't take a level could not explain what it is holding.
  const unavailable = Boolean(settings.provider?.cloud) && levels
  // Every row of the card is shut for the same reasons the page is: a write is out, the answer is
  // this device's cached copy, or cleanup cannot run on a cloud route at all.
  const shut = saving || muted || unavailable
  return (
    <>
      <Group>
        <CleanupRow settings={settings} shut={shut} onClick={onPick} />
      </Group>
      {/* A host too old to take a level draws the model alone. */}
      {levels && (
        <Group>
          <ValueRow
            title="Cleanup level"
            purpose="How much the tidying changes in a take"
            value={levelName(settings.cleanup.level)}
            muted={shut}
            disabled={shut}
            onClick={onLevel}
            data-setting="cleanup-level"
          />
          {hearing && developer && (
            <SwitchRow
              id="stt-hearing-prompt"
              title="Hearing prompt"
              subtitle="Whether the speech model is told this bot's names before it listens"
              checked={settings.hearing.sent}
              disabled={shut}
              onCheckedChange={onHearing}
              data-setting="hearing-prompt"
            />
          )}
        </Group>
      )}
    </>
  )
}

/** The four levels as the sheet lists them: one setting card each, chosen one marked (ADR 0066). */
function LevelPick({
  level,
  saving,
  onPick,
}: {
  level: CleanupLevel
  saving: boolean
  onPick: (level: CleanupLevel) => void
}) {
  const form = usePopupForm()
  const wide = useWide()
  return (
    <div
      className={cn(
        "flex min-h-0 flex-col gap-1.5 overflow-y-auto",
        // Two across in the tablet's sheet, where there is the room to compare them; one column on a
        // phone and in the desktop's drawer, which is a third of the screen wide.
        form === "sheet" && wide && "grid auto-rows-fr grid-cols-2",
      )}
      data-cleanup-levels
    >
      {CLEANUP_LEVEL_ROWS.map((row) => {
        const chosen = row.level === level
        return (
          <button
            key={row.level}
            type="button"
            aria-pressed={chosen}
            disabled={saving}
            onClick={() => onPick(row.level)}
            data-cleanup-level={row.level}
            className={cn(
              "flex h-full flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors",
              chosen ? "border-ring bg-card" : "border-border bg-card hover:bg-muted/40",
            )}
          >
            <span className="flex items-center gap-2">
              <span className="text-base">{row.name}</span>
              {chosen && <CheckIcon className="size-4 shrink-0 text-primary" aria-hidden />}
            </span>
            <span className="text-sm text-muted-foreground">{row.purpose}</span>
            <span className="flex-1 rounded-lg bg-muted px-3 py-2 text-xs leading-snug text-muted-foreground">
              {row.sample}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * The words this bot's speech leans towards: the list, each word removable where it sits, and the
 * header's + to add one — the way General's fallbacks are added. A bot holding none reads as a line
 * of text rather than a card with nothing in it.
 */
function VocabularyPage({ profile, words }: { profile: Profile; words: string[] }) {
  const [adding, setAdding] = useState(false)
  const save = (next: string[]) => void updateProfile(profile.id, { vocabulary: next })

  // Adding is the screen's own action, in its header: a word is the page's content, not a setting
  // among settings, so it isn't a row above the list.
  useHeaderAction(
    "add",
    <Button
      variant="outline"
      size="icon-lg"
      className={HEADER_BUTTON}
      aria-label="Add a word"
      title="Add a word"
      data-vocabulary-add
      onClick={() => setAdding(true)}
    >
      <PlusIcon />
    </Button>,
  )

  return (
    <div className="flex flex-col gap-4" data-vocabulary>
      {words.length ? (
        <Group>
          {words.map((word) => (
            <div key={word} className="flex items-center gap-1 bg-card">
              <span className="min-w-0 flex-1 truncate px-5 py-3.5 text-base">{word}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className="mr-3 size-11 shrink-0"
                aria-label={`Remove ${word}`}
                onClick={() => save(removeWord(words, word))}
              >
                <XIcon />
              </Button>
            </div>
          ))}
        </Group>
      ) : (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">No words yet.</p>
      )}

      <AddWordSheet
        open={adding}
        onOpenChange={setAdding}
        onAdd={(word) => save(addWord(words, word))}
      />
    </div>
  )
}

/**
 * Adding a word, in the sheet the header's + opens: one field and Add, which writes the word into the
 * bot's record and closes — as every other + in the settings does. Closing without writing adds
 * nothing, and the sheet is blank again the next time it opens.
 */
function AddWordSheet({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (word: string) => void
}) {
  const [draft, setDraft] = useState("")
  const ready = Boolean(cleanWord(draft))
  return (
    <Popup
      open={open}
      onOpenChange={(next) => {
        if (!next) setDraft("")
        onOpenChange(next)
      }}
    >
      <PopupContent>
        <PopupHeader>
          <PopupTitle>Add a word</PopupTitle>
        </PopupHeader>
        <form
          className="flex flex-col gap-4 px-4 pb-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!ready) return
            onAdd(draft)
            setDraft("")
            onOpenChange(false)
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="vocabulary-word" className={fieldLabelClass}>
              Word
            </Label>
            <Input
              id="vocabulary-word"
              className={fieldInputClass}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              maxLength={MAX_WORD}
              placeholder="A name or a word"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </div>
          <Button type="submit" size="lg" className="h-11 rounded-full" disabled={!ready}>
            <PlusIcon data-icon="inline-start" />
            Add
          </Button>
        </form>
      </PopupContent>
    </Popup>
  )
}
