/**
 * A bot's dictation, on its profile: the words its speech leans towards, and the model and level a
 * finished take is tidied at. None of the three is a `config.yaml` key, so the host's `stt` tab cannot
 * draw them; they stand where a reader looks for what the bot is, beside the model it thinks with
 * (ADR 0063, ADR 0234).
 *
 * The cleanup rows read and write the plugin's `speech` record, and are drawn once the host has
 * answered — this device's cached answer first, muted until a fresh one lands (ADR 0132). The
 * vocabulary is the bot's own record, so it is drawn whatever the host says.
 */
import { useState } from "react"
import { CheckIcon, PlusIcon, XIcon } from "lucide-react"

import { BackButton } from "@/components/back-button"
import { Banner } from "@/components/banner"
import { ChatHeader } from "@/components/chat/chat-header"
import { useDeveloper } from "@/components/developer-only"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import {
  Caption,
  fieldInputClass,
  fieldLabelClass,
  Group,
  ModelPick,
  PickList,
  PickSurface,
  SwitchRow,
  ValueRow,
} from "@/components/settings-chrome"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updateProfile, type Profile } from "@/lib/db"
import { DICTATION } from "@/lib/dictation"
import { usePluginFeature } from "@/lib/features"
import { useSpeech } from "@/lib/host-speech"
import { useWide } from "@/lib/media"
import { botModel, fullModel, useModelInfo } from "@/lib/model-info"
import { usePopupForm } from "@/lib/popup-form"
import {
  CLEANUP_LEVEL_ROWS,
  dictationOn,
  levelName,
  marked,
  measuredLine,
  modelSize,
  type CleanupLevel,
  type SpeechModel,
  type SpeechSettings,
} from "@/lib/speech"
import { plural } from "@/lib/tools"
import { cn } from "@/lib/utils"
import { MAX_WORD, addWord, cleanWord, readVocabulary, removeWord } from "@/lib/vocabulary"

/**
 * The profile's AI Dictation group: a caption over the cleanup's card and the vocabulary's own. A
 * host that can't hear a take draws neither, since there is nothing for either to set.
 *
 * The group draws the page's speech read rather than asking for one: a read that failed is said at
 * the top of the page, beside the plugin's own alert, so the group has only its write's refusal to
 * draw (ADR 0253).
 */
export function ProfileDictation({
  profile,
  speech,
  onVocabulary,
}: {
  profile: Profile
  /** The page's own read of the host's speech settings, drawn here (ADR 0253). */
  speech: ReturnType<typeof useSpeech>
  /** Where the vocabulary row opens the words: the profile's own sub-screen. */
  onVocabulary: () => void
}) {
  const answer = usePluginFeature(profile, DICTATION)
  const settings = speech.supported ? speech.settings : undefined
  // Nothing fresh has landed: what the cleanup rows hold is this device's older copy, so nothing is
  // written from it.
  const muted = speech.stale
  const words = readVocabulary(profile.vocabulary)
  const info = useModelInfo(profile)
  const own = botModel(profile, info)
  const developer = useDeveloper()
  const [pick, setPick] = useState<"cleanup" | "level" | "model">()
  // The take leaves the host: Cleanup never runs on one a vendor transcribed (ADR 0082). A host that
  // carries no level is not shut for it, since it could not explain what it is holding.
  const unavailable = Boolean(settings?.provider?.cloud) && speech.levels
  // Every row is shut for the same reasons: a write is out, the answer is this device's copy, or the
  // tidying cannot run here at all.
  const shut = speech.saving || muted || unavailable

  // A host that hasn't answered yet draws no row of its own, rather than a card that flashes blank;
  // a host that answered "no" draws none at all.
  if (answer !== "yes") return null

  return (
    <>
      <Caption>AI Dictation</Caption>
      {/* A write's refusal has nothing a retry could re-run, so it draws no control. */}
      {speech.problem && <Banner tone="error">{speech.problem}</Banner>}

      <Group>
        {/* The master switch Hermes keeps in `stt.enabled` — the same key the host's own `stt` tab
            writes, so the composer's mic follows it here as it does there (ADR 0253). */}
        {settings && speech.stt && (
          <SwitchRow
            id="stt-enabled"
            title="AI Dictation"
            checked={dictationOn(settings) === true}
            disabled={shut}
            onCheckedChange={(on) =>
              speech.saving ? undefined : void speech.writeStt("stt.enabled", on)
            }
            data-setting="dictation-enabled"
          />
        )}
        {/* The model a take is heard on: the host's own catalogue, each row carrying the download it
            costs and the factor this host measured it at (ADR 0075). */}
        {settings && (
          <ValueRow
            title="Speech model"
            purpose="The model this bot's takes are heard on"
            value={settings.model}
            muted={shut}
            disabled={shut}
            onClick={() => setPick("model")}
            data-setting="speech-model"
          />
        )}
        {settings && (
          <CleanupRow settings={settings} shut={shut} onClick={() => setPick("cleanup")} />
        )}
        {settings && speech.levels && (
          <ValueRow
            title="Cleanup level"
            purpose="How much the tidying changes in a take"
            value={levelName(settings.cleanup.level)}
            muted={shut}
            disabled={shut}
            onClick={() => setPick("level")}
            data-setting="cleanup-level"
          />
        )}
        {settings && speech.hearing && developer && (
          <SwitchRow
            id="stt-hearing-prompt"
            title="Hearing prompt"
            subtitle="Whether the speech model is told this bot's names before it listens"
            checked={settings.hearing.sent}
            disabled={shut}
            onCheckedChange={(sent) => (speech.saving ? undefined : void speech.setHearing(sent))}
            data-setting="hearing-prompt"
          />
        )}
        <ValueRow
          title="Vocabulary"
          purpose="The words this bot's speech leans towards"
          value={words.length ? plural(words.length, "word", "words") : ""}
          onClick={onVocabulary}
          data-setting="vocabulary"
        />
      </Group>

      {settings && (
        <PickSurface
          open={pick === "model"}
          onOpenChange={(open) => !open && setPick(undefined)}
          title="Speech model"
        >
          {settings.models.length ? (
            <PickList
              label="Speech models"
              selected={settings.model}
              options={settings.models.map((row) => ({
                id: row.name,
                label: row.name,
                detail: modelDetail(row),
                badge: modelBadge(row),
              }))}
              onPick={(name) => {
                if (!speech.saving) void speech.choose(name)
                setPick(undefined)
              }}
            />
          ) : (
            <p className="px-1 py-2 text-sm text-muted-foreground">
              This host lists no speech models.
            </p>
          )}
        </PickSurface>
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
    </>
  )
}

/** What a model's row says under its name: the download it costs, and how this host timed it. */
function modelDetail(row: SpeechModel): string {
  return [modelSize(row.sizeMb), measuredLine(row)].filter(Boolean).join(" · ")
}

/**
 * What a model's row says beside its name: the facts its tick cannot — that this host hears speech
 * faster than it is said on it, that the next take still has to download it, and the row this
 * host's own measurement recommends.
 */
function modelBadge(row: SpeechModel): string | undefined {
  const marks = [marked(row), row.recommended && !row.inUse ? "Recommended" : null]
  return marks.filter(Boolean).join(" · ") || undefined
}

/** The cleanup model's row: its value, or why this host won't let Gots pick it. */
function CleanupRow({
  settings,
  shut,
  onClick,
}: {
  settings: SpeechSettings | undefined
  /** The row is shut: a write is out, the answer is this device's copy, or the take leaves the host. */
  shut: boolean
  onClick: () => void
}) {
  const pick = settings?.cleanup.model
  // A host that won't say which model tidies a take can't be offered the pick: the row is drawn
  // disabled, with whatever the host said.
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
 * The bot's words on a screen of their own: the list, each word removable where it sits, and the bar's
 * + to add one — a document of the bot's rather than a setting among settings, so it takes the
 * profile's place the way one of its files does. A bot holding none reads as a line of text.
 *
 * The bar's way out is a back rather than a close: the screen was pushed from the profile, and a
 * reader steps back onto the row that counts the words rather than dismissing a pop-up.
 */
export function VocabularyScreen({
  profile,
  onClose,
}: {
  profile: Profile
  /** The way back: the profile tab the row stands on. */
  onClose: () => void
}) {
  const words = readVocabulary(profile.vocabulary)
  const [adding, setAdding] = useState(false)
  const save = (next: string[]) => void updateProfile(profile.id, { vocabulary: next })

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-vocabulary-screen>
      <ChatHeader
        pinned
        title="Vocabulary"
        leading={<BackButton label="Back" onClick={onClose} />}
        actions={
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label="Add a word"
            title="Add a word"
            data-vocabulary-add
            onClick={() => setAdding(true)}
          >
            <PlusIcon />
          </Button>
        }
      />
      <div className={cn("flex flex-col gap-4 px-4 py-4")} data-vocabulary>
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
      </div>

      <AddWordSheet
        open={adding}
        onOpenChange={setAdding}
        onAdd={(word) => save(addWord(words, word))}
      />
    </div>
  )
}

/**
 * Adding a word, in the sheet the bar's + opens: one field and Add, which writes the word into the
 * bot's record and closes. Closing without writing adds nothing, and the sheet is blank again the
 * next time it opens.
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
