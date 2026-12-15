/**
 * How a redesign story shows a screen: in a device at its real size, under the frame's name, its
 * fact tag and the board's note. A phone is 390 by 844; a tablet 1024 by 768; a desktop 1280 by 800.
 * The screen inside draws as it would on that device, so a story is the frame on the board.
 */
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"
import type { FrameSpec, SpecCard } from "./details"
import { FactTag } from "./fact-tag"

export type Device = "phone" | "tablet" | "desktop"

const SIZE: Record<Device, [number, number]> = {
  phone: [390, 844],
  tablet: [1024, 768],
  desktop: [1280, 800],
}

export function DeviceFrame({
  device = "phone",
  children,
  className,
}: {
  device?: Device
  children: ReactNode
  className?: string
}) {
  const [width, height] = SIZE[device]
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden bg-background shadow-sm ring-1 ring-border",
        device === "phone" ? "rounded-[44px]" : "rounded-2xl",
        className,
      )}
      style={{ width, height }}
    >
      {children}
    </div>
  )
}

/** A frame's caption: its name and tag, then the note that says what in it is real. */
export function FrameCaption({ frame }: { frame: Pick<FrameSpec, "label" | "note" | "fact"> }) {
  return (
    <div className="flex max-w-[390px] flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold">{frame.label}</h2>
        <FactTag fact={frame.fact} />
      </div>
      <p className="text-sm text-pretty text-muted-foreground">{frame.note}</p>
    </div>
  )
}

/** One frame as a story draws it: the caption over the device. */
export function Framed({
  frame,
  device,
  children,
}: {
  frame: FrameSpec
  device?: Device
  children: ReactNode
}) {
  return (
    <figure className="flex w-max flex-col gap-3">
      <FrameCaption frame={frame} />
      <DeviceFrame device={device ?? frame.device}>{children}</DeviceFrame>
    </figure>
  )
}

/** A board's spec cards: sizes, gestures, what it needs, in the board's own words. */
export function SpecCards({ specs }: { specs: SpecCard[] }) {
  return (
    <div className="grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {specs.map((s) => (
        <section key={s.title} className="rounded-2xl bg-card p-4 ring-1 ring-border">
          <h3 className="mb-2 font-semibold">{s.title}</h3>
          <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted-foreground">
            {s.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
