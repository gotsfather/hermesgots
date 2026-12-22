/**
 * Dates and numbers in the reader's words, from formatters made once. `Date.prototype.toLocale*`
 * builds a new `Intl` formatter on every call, about 40 µs each against well under 1 µs for a kept
 * one, and a list draws a date for every row on every draw. These answer exactly what
 * `toLocaleDateString`, `toLocaleTimeString` and `toLocaleString` answer for the same arguments, in
 * the same order after the date, defaults included, which `scripts/test-format.mjs` holds them to. The lint refuses the
 * `toLocale*` calls everywhere else.
 */

type Required = "date" | "time" | "any"
type Defaults = "date" | "time" | "all"

const DATE_FIELDS = ["weekday", "year", "month", "day"] as const
const TIME_FIELDS = ["dayPeriod", "hour", "minute", "second", "fractionalSecondDigits"] as const

/**
 * The options a `toLocale*String` call formats with: the ones given, and the fields it adds when
 * none of the kind it needs were given (ECMA-402's ToDateTimeOptions).
 */
function withDefaults(options: Intl.DateTimeFormatOptions, required: Required, defaults: Defaults) {
  const given = options as Record<string, unknown>
  let need = true
  if (required !== "time" && DATE_FIELDS.some((field) => given[field] !== undefined)) need = false
  if (required !== "date" && TIME_FIELDS.some((field) => given[field] !== undefined)) need = false
  if (options.dateStyle !== undefined || options.timeStyle !== undefined) need = false
  // A date alone refuses a time style, and a time alone a date style, as the calls they stand for do.
  if (required === "date" && options.timeStyle !== undefined)
    throw new TypeError("Invalid option : timeStyle")
  if (required === "time" && options.dateStyle !== undefined)
    throw new TypeError("Invalid option : dateStyle")
  if (!need) return options
  return {
    ...options,
    ...(defaults !== "time" ? { year: "numeric", month: "numeric", day: "numeric" } : {}),
    ...(defaults !== "date" ? { hour: "numeric", minute: "numeric", second: "numeric" } : {}),
  } satisfies Intl.DateTimeFormatOptions
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale ?? ""}\n${JSON.stringify(options)}`
  let kept = formatters.get(key)
  if (!kept) formatters.set(key, (kept = new Intl.DateTimeFormat(locale, options)))
  return kept
}

type When = number | Date

/** What `new Date(at).toLocaleDateString(locale, options)` answers. */
export function dateWords(at: When, locale?: string, options: Intl.DateTimeFormatOptions = {}) {
  return formatter(locale, withDefaults(options, "date", "date")).format(at)
}

/** What `new Date(at).toLocaleTimeString(locale, options)` answers. */
export function timeWords(at: When, locale?: string, options: Intl.DateTimeFormatOptions = {}) {
  return formatter(locale, withDefaults(options, "time", "time")).format(at)
}

/** What `new Date(at).toLocaleString(locale, options)` answers: the date and the time. */
export function momentWords(at: When, locale?: string, options: Intl.DateTimeFormatOptions = {}) {
  return formatter(locale, withDefaults(options, "any", "all")).format(at)
}

const numbers = new Map<string, Intl.NumberFormat>()

/** What `count.toLocaleString(locale, options)` answers. */
export function numberWords(
  count: number,
  locale?: string,
  options: Intl.NumberFormatOptions = {},
) {
  const key = `${locale ?? ""}\n${JSON.stringify(options)}`
  let kept = numbers.get(key)
  if (!kept) numbers.set(key, (kept = new Intl.NumberFormat(locale, options)))
  return kept.format(count)
}
