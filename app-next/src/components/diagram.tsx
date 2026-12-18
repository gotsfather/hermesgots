import { memo, useEffect, useId, useRef, useState } from "react"
import { useTheme } from "next-themes"

import { CodeFrame, CodeSource } from "@/components/code-block"
import { Presence } from "@/components/presence"
import { SheetFrame } from "@/components/sheets"
import { paletteOf } from "@/lib/diagram-palette"
import { failureLine, NotLoaded } from "@/lib/mermaid-failure"
import { mermaidTheme } from "@/lib/mermaid-theme"

/**
 * A closed ```mermaid fence, drawn where the fence stood (ADR 0146's rule, drawn by app-next): the
 * code block's own frame, so the reader sees the label and the Copy code control they would have had,
 * with the picture in the body instead of the source.
 *
 * mermaid is asked for on an effect, never imported at the top: the fence's source is already drawn
 * and the drawing replaces it where it stands, so nothing is empty and nothing flashes. A chunk that
 * cannot be fetched takes the same path as a source that will not parse — the source, plus one quiet
 * line under it, and never a stack trace.
 */
export const Diagram = memo(function Diagram({ source }: { source: string }) {
  // The frame's own plate, not a wrapper around it: the palette reads the surface the drawing really
  // stands on.
  const frame = useRef<HTMLDivElement>(null)
  const dark = useTheme().resolvedTheme === "dark"
  const [drawing, setDrawing] = useState<Drawing>(WAITING)
  const [open, setOpen] = useState(false)
  // mermaid selects the svg it draws by the id it is handed, so the id has to be a plain DOM id —
  // some React versions answer `useId` with `:r0:`.
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`

  useEffect(() => {
    const element = frame.current
    if (!element) return
    let live = true
    draw({ element, id, source, dark, live: () => live }).then(
      (svg) => {
        if (live) setDrawing({ kind: "drawn", svg })
      },
      (error) => {
        if (live) setDrawing({ kind: "failed", line: failureLine(error) })
      },
    )
    return () => {
      live = false
    }
  }, [dark, id, source])

  return (
    <>
      <CodeFrame
        ref={frame}
        slot="diagram"
        surface="card"
        language="mermaid"
        code={source}
        className="my-1"
      >
        {drawing.kind === "drawn" ? (
          <button
            type="button"
            data-slot="diagram-drawing"
            aria-label="Open the diagram larger"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="block w-full cursor-zoom-in appearance-none p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span
              className="block px-3 py-3 [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: drawing.svg }}
            />
          </button>
        ) : (
          // The source in the code face, at the measure a code block reads it at, so the drawing's
          // arrival moves nothing.
          <CodeSource surface="card">{source}</CodeSource>
        )}
        {drawing.kind === "failed" ? (
          <p data-slot="diagram-line" className="px-3 pb-2.5 text-xs text-muted-foreground">
            {drawing.line}
          </p>
        ) : null}
      </CodeFrame>
      {drawing.kind === "drawn" ? (
        <Presence>
          {open && <DiagramSheet svg={drawing.svg} id={id} onClose={() => setOpen(false)} />}
        </Presence>
      ) : null}
    </>
  )
})

/**
 * The drawing, larger: the app's own sheet (`SheetFrame`), which rises from the bottom edge on a
 * phone and is a centred card from 1024 px. A diagram wider than the sheet scrolls sideways at its
 * own width rather than being shrunk to nothing.
 */
export function DiagramSheet({
  svg,
  id,
  onClose,
}: {
  /** The svg the frame drew, as mermaid answered it. */
  svg: string
  /** The id that svg was drawn under, so its copy can be renamed. */
  id: string
  onClose: () => void
}) {
  const width = widthOf(svg)
  return (
    <SheetFrame label="Diagram" onClose={onClose}>
      <div className="max-h-[80dvh] overflow-auto p-4">
        <div
          style={{ width: width || undefined }}
          className="[&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: sheetCopy(svg, id) }}
        />
      </div>
    </SheetFrame>
  )
}

/** The width a drawing was made at, off its own viewBox. */
function widthOf(svg: string) {
  const box = /\sviewBox="\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+([\d.]+)/.exec(svg)
  return box ? Math.round(Number(box[1])) : 0
}

/** mermaid removes an element by the id it was handed whenever it draws again, so the sheet's copy is renamed. */
const sheetCopy = (svg: string, id: string) => svg.split(id).join(`${id}-sheet`)

type Drawing =
  | { kind: "waiting" }
  | { kind: "drawn"; svg: string }
  | { kind: "failed"; line: string }

const WAITING: Drawing = { kind: "waiting" }

type Mermaid = typeof import("mermaid").default

let loading: Promise<Mermaid> | undefined
function load() {
  loading ??= import("mermaid").then(
    (module) => module.default,
    (error) => {
      // A failed fetch is asked for again by the next diagram, never answered from a cached rejection.
      loading = undefined
      throw new NotLoaded(error)
    },
  )
  return loading
}

/** The renders waiting their turn: mermaid keeps one global config, so two at once would share colours. */
let renderQueue: Promise<unknown> = Promise.resolve()
function serially<T>(work: () => Promise<T>): Promise<T> {
  const next = renderQueue.then(work, work)
  renderQueue = next.catch(() => undefined)
  return next
}

async function draw({
  element,
  id,
  source,
  dark,
  live,
}: {
  element: HTMLElement
  id: string
  source: string
  dark: boolean
  live: () => boolean
}) {
  const mermaid = await load()
  return serially(async () => {
    if (!live()) return ""
    mermaid.initialize({
      startOnLoad: false,
      theme: "base",
      darkMode: dark,
      themeVariables: mermaidTheme(paletteOf(element)),
      securityLevel: "strict",
      suppressErrorRendering: true,
    })
    const { svg } = await mermaid.render(id, source)
    return svg
  })
}
