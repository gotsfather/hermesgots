import type { CSSProperties } from "react"

/**
 * A canvas's hue, as both-mode variables (the pattern `hubStyle` uses for a bot's colour): the
 * style sets a light and a dark value, and `CANVAS_HUE_CLASS` picks one by the app's mode.
 */
export function canvasHueStyle(hue: number): CSSProperties {
  return {
    "--cv-plate-l": `oklch(0.95 0.03 ${hue})`,
    "--cv-plate-d": `oklch(0.3 0.04 ${hue})`,
    "--cv-pale-l": `oklch(0.94 0.04 ${hue})`,
    "--cv-pale-d": `oklch(0.33 0.05 ${hue})`,
    "--cv-ink-l": `oklch(0.42 0.12 ${hue})`,
    "--cv-ink-d": `oklch(0.82 0.1 ${hue})`,
    "--cv-bar-l": `oklch(0.62 0.13 ${hue})`,
    "--cv-bar-d": `oklch(0.7 0.12 ${hue})`,
  } as CSSProperties
}

export const CANVAS_HUE_CLASS =
  "[--cv-plate:var(--cv-plate-l)] [--cv-pale:var(--cv-pale-l)] [--cv-ink:var(--cv-ink-l)] [--cv-bar:var(--cv-bar-l)] dark:[--cv-plate:var(--cv-plate-d)] dark:[--cv-pale:var(--cv-pale-d)] dark:[--cv-ink:var(--cv-ink-d)] dark:[--cv-bar:var(--cv-bar-d)]"
