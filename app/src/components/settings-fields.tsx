/**
 * The two fields a provider's form is made of: a labelled text field, and a key field that keeps what
 * is typed behind a show toggle.
 *
 * They live here rather than beside the screen that first drew them because two screens hold them now
 * — the LLM Providers page and the provider screen on a bot's profile (ADR 0254) — and a second copy
 * of a key field is a second place a secret is drawn from.
 */
import { useState, type ComponentProps } from "react"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import { fieldInnerClass, fieldInputClass, fieldLabelClass } from "@/components/settings-chrome"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"

/**
 * One labelled field of a form: the label above, and the filled pill a thumb can find. `name` is both
 * the label's target and the mark the field is read by (`data-llm-endpoint-model`), so a test names
 * the setting rather than a position, and a name a setting grows later is a field here and nowhere
 * else. `prefix` is whose form it is — an endpoint's, whose fields are marked `llm-endpoint-…`, a
 * provider's, marked `llm-provider-…`, or a profile's provider screen, marked `provider-…` — so two
 * forms on one page never answer to the same name.
 */
export function Field({
  name,
  label,
  prefix = "llm-endpoint",
  ...input
}: { name: string; label: string; prefix?: string } & Omit<
  ComponentProps<typeof Input>,
  "className" | "id"
>) {
  const id = `${prefix}-${name}`
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={fieldLabelClass}>
        {label}
      </label>
      <Input
        id={id}
        className={fieldInputClass}
        {...{ [`data-${prefix}-${name}`]: name }}
        {...input}
      />
    </div>
  )
}

/**
 * The key field a provider's form holds: filled, typed into at 16px, and masked behind a show toggle.
 * The mask the row drew is its placeholder, so an empty field keeps the key that is there and only a
 * typed key replaces one.
 */
export function KeyField({
  id,
  label,
  attribute,
  placeholder,
  value,
  onChange,
}: {
  id: string
  label: string
  /** The mark the field is read by: a page's form and the profile's name it the same way. */
  attribute: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={fieldLabelClass}>
        {label}
      </label>
      <InputGroup className="h-12 rounded-full bg-muted">
        <InputGroupInput
          id={id}
          className={fieldInnerClass}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          type={shown ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          {...{ [attribute]: true }}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-sm"
            className="mr-1 size-10 rounded-full"
            aria-label={shown ? "Hide key" : "Show key"}
            onClick={() => setShown((open) => !open)}
          >
            {shown ? <EyeOffIcon /> : <EyeIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  )
}
