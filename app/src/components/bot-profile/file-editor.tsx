/**
 * One of the bot's files, edited whole: its words in a field that fills the screen, and the app's one
 * actions bar under them. Save writes the file through the bot's host; Cancel or the way back asks
 * first where the field holds a change, since a file is the bot's own words and nothing keeps a copy.
 */
import { useEffect, useState } from "react"

import { Refusal } from "@/components/banner"
import {
  FormActions,
  FormFoot,
  fieldLabelClass,
  formColumnClass,
  useScreenRefusal,
} from "@/components/settings-chrome"
import { useUnsavedChanges } from "@/lib/unsaved"
import type { Profile } from "@/lib/db"
import { saveProfileFile, useProfileFiles } from "@/lib/profile-files"
import { cn } from "@/lib/utils"

/** What each file is called where a reader meets it. */
export const FILE_TITLES: Record<string, string> = {
  soul: "Soul",
  user: "User",
  memory: "Memory",
}

export function ProfileFileEditor({
  profile,
  file,
  onClose,
}: {
  profile: Profile
  /** The file's id: `soul`, `user` or `memory`. */
  file: string
  onClose: () => void
}) {
  const files = useProfileFiles(profile)
  const held = files?.find((one) => one.id === file)
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const refusal = useScreenRefusal()
  // The host's words land after the screen opens, so the field takes them the moment they do — and
  // again after a save, where the write's own answer is what the field now holds.
  useEffect(() => {
    if (held) setDraft(held.text)
  }, [held?.text, held?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const changed = held !== undefined && draft !== held.text
  useUnsavedChanges(changed)
  const title = FILE_TITLES[file] ?? "File"
  const id = `profile-file-${file}`

  return (
    <form
      className={formColumnClass}
      onSubmit={(event) => {
        event.preventDefault()
        setBusy(true)
        void refusal
          .write("save that", async () => saveProfileFile(profile, file, draft))
          .finally(() => setBusy(false))
      }}
    >
      <div className="flex flex-1 flex-col gap-2">
        <label htmlFor={id} className={fieldLabelClass}>
          {title}
        </label>
        <textarea
          id={id}
          data-profile-file={file}
          className={cn(
            "min-h-64 flex-1 resize-none rounded-2xl bg-muted p-4 font-code text-sm",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          )}
          spellCheck={false}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={held === undefined ? "Reading…" : undefined}
        />
      </div>
      <Refusal hold={refusal} />
      <FormFoot>
        <FormActions
          onCancel={onClose}
          disabled={!changed}
          busy={busy}
        />
      </FormFoot>
    </form>
  )
}
