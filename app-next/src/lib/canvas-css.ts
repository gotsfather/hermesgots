/**
 * A canvas version's compiled classes: the page's markup is what its Tailwind is compiled from, so a
 * version's CSS is the same every time. Kept in memory for the session, and the compiler is loaded
 * only once a canvas opens, so the app's first load doesn't carry it.
 */
const held = new Map<string, Promise<string>>()

export function canvasCss(id: string, version: number, html: string): Promise<string> {
  const key = `${id}:${version}`
  const kept = held.get(key)
  if (kept) return kept
  const made = (async () => {
    const [{ canvasClasses, compileCanvasCss }, base] = await Promise.all([
      import("@/lib/canvas-tailwind"),
      import("tailwindcss/index.css?raw").then((m) => m.default),
    ])
    return compileCanvasCss(base, canvasClasses(html))
  })()
  // A compile that failed is tried again next time rather than kept.
  made.catch(() => held.delete(key))
  held.set(key, made)
  return made
}
