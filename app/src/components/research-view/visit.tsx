import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react"
import {
  BanknoteIcon,
  BedDoubleIcon,
  CalendarCheckIcon,
  CalendarIcon,
  ClockIcon,
  HourglassIcon,
  LandmarkIcon,
  SunIcon,
  TicketIcon,
  EyeOffIcon,
  HouseIcon,
  MapPinIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  StoreIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react"

import { Chip, ChipRow } from "@/components/chip"
import { Popup, PopupContent, PopupHeader, PopupTitle } from "@/components/popup"
import { CiteChip, Prose, Waiting } from "@/components/research-view/common"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { MONTHS } from "@/lib/format"
import {
  DIET_LEVEL_NAMES,
  STRICT_DIETS,
  VISIT_GROUPS,
  VISIT_SECTIONS,
  checkedOn,
  dietName,
  factsLine,
  hasFood,
  hiddenLine,
  mapsUrl,
  placeLine,
  rentalsUrl,
  type Diet,
  type DietLevel,
  type Mission,
  type Span,
  type VisitArea,
  type VisitBrief,
  type VisitImage,
  type VisitPlace,
  type VisitSection,
  type VisitFact,
  type VisitFactKind,
  type VisitStay,
  type VisitVenue,
  VISIT_FACT_NAMES,
} from "@/lib/research-model"
import { useImageReady } from "@/lib/image"
import { cn } from "@/lib/utils"

/**
 * The map a part's things are drawn on, handed in by the app. The share page hands in none: a map's
 * tiles come from a third party, and a stranger opening a link should ask nobody but the share site.
 */
export type VisitMapView = ComponentType<{
  points: { lat: number; lng: number; label: string }[]
  label: string
}>
export const VisitMap = createContext<VisitMapView | null>(null)

function ProsePart({
  label,
  paragraphs,
  onCite,
}: {
  label: string
  paragraphs: Span[][]
  onCite: (id: string) => void
}) {
  if (!paragraphs.length) return null
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Prose paragraphs={paragraphs} onCite={onCite} className="leading-6" />
    </div>
  )
}

/** The one pill a card's foot has room for: where it leads and what it says. */
type FootAction = { href: string; label: string; icon: LucideIcon; aria: string }

function CardFoot({
  item,
  where,
  photo,
  action,
}: {
  item: { name: string; area?: string; checkedAt: number; unconfirmed?: boolean }
  where?: VisitBrief["place"]
  /** A picture drawn too small to carry its own credit, credited here. */
  photo?: VisitImage
  /** Where the foot leads; the place on a map unless a card says otherwise. */
  action?: FootAction
}) {
  const credit = photo && factsLine([photo.credit, photo.license])
  const link = action ?? {
    href: mapsUrl(item.name, item.area ?? "", where),
    label: "Open in Maps",
    icon: MapPinIcon,
    aria: `${item.name} on a map`,
  }
  const Icon = link.icon
  return (
    <div className="-mb-2 flex items-center gap-2 border-t pt-2">
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {item.unconfirmed && (
          <Badge variant="outline" className="text-muted-foreground">
            Unconfirmed
          </Badge>
        )}
        {item.checkedAt > 0 && <span>Checked {checkedOn(item.checkedAt)}</span>}
        {credit &&
          (photo?.page ? (
            <a
              href={photo.page}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Photo: {credit}
            </a>
          ) : (
            <span>Photo: {credit}</span>
          ))}
      </span>
      <Button
        variant="ghost"
        size="lg"
        className="-mr-2 h-11 shrink-0 rounded-full px-3"
        nativeButton={false}
        render={<a href={link.href} target="_blank" rel="noreferrer" aria-label={link.aria} />}
      >
        <Icon data-icon="inline-start" />
        {link.label}
      </Button>
    </div>
  )
}

/** A picture that can't be read takes nothing: the card reads as it would with none. */
function Photo({
  image,
  className,
  caption = true,
}: {
  image: VisitImage
  className?: string
  /** Drawn on the picture unless a smaller frame carries the credit in its foot. */
  caption?: boolean
}) {
  const { ready, onLoad } = useImageReady(image.url)
  const [failed, setFailed] = useState<string>()
  if (failed === image.url) return null
  const credit = caption && factsLine([image.credit, image.license])
  return (
    <figure data-photo className={cn("relative overflow-hidden bg-muted", className)}>
      {!ready && <Skeleton className="absolute inset-0 rounded-none" />}
      <img
        src={image.url}
        alt={image.alt}
        loading="lazy"
        onLoad={onLoad}
        onError={() => setFailed(image.url)}
        className={cn(
          "size-full object-cover transition-opacity",
          ready ? "opacity-100" : "opacity-0",
        )}
      />
      {credit && (
        <figcaption className="absolute right-1.5 bottom-1.5 max-w-[calc(100%-0.75rem)]">
          {image.page ? (
            <a
              href={image.page}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center rounded-full bg-foreground/70 px-3 text-[11px] text-background underline-offset-2 hover:underline"
            >
              {credit}
            </a>
          ) : (
            <span className="flex min-h-11 items-center rounded-full bg-foreground/70 px-3 text-[11px] text-background">
              {credit}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  )
}

const LEVEL_ICONS: Record<DietLevel, typeof ShieldCheckIcon> = {
  certified: ShieldCheckIcon,
  stated: StoreIcon,
  reported: MessageSquareIcon,
}

function DietBadge({
  diet,
  level,
  claim,
  onCite,
}: {
  diet: Diet
  level: DietLevel
  claim: string
  onCite: (id: string) => void
}) {
  const Icon = LEVEL_ICONS[level]
  const warn = level === "reported" && STRICT_DIETS.includes(diet)
  return (
    <span data-diet={diet} data-level={level} className="inline-flex items-center">
      <Badge
        variant={level === "certified" ? "default" : "outline"}
        className={cn(
          "h-6 px-2.5",
          level === "certified" && "bg-success/15 text-success",
          warn && "border-warning/40 bg-warning/10 text-warning-ink",
        )}
      >
        <Icon data-icon="inline-start" />
        {dietName(diet)} · {DIET_LEVEL_NAMES[level]}
      </Badge>
      <CiteChip id={claim} onCite={onCite} />
    </span>
  )
}

/** A plain line of a card's prose, for a row that names it without its citations. */
const plain = (paragraphs: Span[][]) =>
  paragraphs
    .flat()
    .map((span) => span.text)
    .join("")
    .trim()

const FACT_ICONS: Record<VisitFactKind, LucideIcon> = {
  hours: ClockIcon,
  entry: TicketIcon,
  duration: HourglassIcon,
  best_time: SunIcon,
  rate: BanknoteIcon,
  meals: UtensilsIcon,
  booking: CalendarCheckIcon,
}

/** Any named card of the guide: a place to see, a venue, an area or a hotel, with what it is. */
type Thing =
  | { kind: "place"; item: VisitPlace }
  | { kind: "venue"; item: VisitVenue }
  | { kind: "area"; item: VisitArea }
  | { kind: "stay"; item: VisitStay }

const THING_ICONS: Record<Thing["kind"], LucideIcon> = {
  place: LandmarkIcon,
  venue: UtensilsIcon,
  area: MapPinIcon,
  stay: BedDoubleIcon,
}

/** The facts line under a card's name: what it is, where, and its price or how far. */
function factsOf(thing: Thing) {
  switch (thing.kind) {
    case "place":
      return factsLine([thing.item.kind, thing.item.area, thing.item.travel])
    case "venue":
      return factsLine([thing.item.cuisine, thing.item.area, thing.item.price])
    case "area":
      return thing.item.suits ? `Good for ${thing.item.suits.toLowerCase()}` : ""
    case "stay":
      return factsLine([thing.item.kind, thing.item.area, thing.item.price])
  }
}

/** The one fact a row has room for beside its facts line: a night's rate, the hours, the time. */
const LEAD_FACT: VisitFactKind[] = ["rate", "hours", "duration", "entry", "meals"]
const leadFact = (facts: VisitFact[]) =>
  LEAD_FACT.map((kind) => facts.find((fact) => fact.kind === kind)).find(Boolean)

/**
 * A named thing as one row of its list: a thumbnail, its name over what it is, one line of why, and
 * the few words and the one fact it is scanned by. The prose, the history and every citation wait in
 * the detail it opens, so a list of twenty reads as a list.
 */
function ThingRow({ thing, onOpen }: { thing: Thing; onOpen: () => void }) {
  const { item } = thing
  const facts = factsOf(thing)
  const lead = leadFact(item.facts ?? [])
  const tags = item.tags ?? []
  const LeadIcon = lead && FACT_ICONS[lead.kind]
  const diets = thing.kind === "venue" ? thing.item.diets : []
  const Icon = THING_ICONS[thing.kind]
  return (
    <Card size="sm" className="p-0" {...{ [`data-${thing.kind}`]: item.id }}>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full items-start gap-3 rounded-[inherit] p-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {item.image ? (
          <Photo image={item.image} caption={false} className="size-18 shrink-0 rounded-xl" />
        ) : (
          <span className="flex size-18 shrink-0 items-center justify-center rounded-xl bg-muted">
            <Icon className="size-5 text-muted-foreground" />
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-semibold">{item.name}</span>
          {facts && <span className="truncate text-sm text-muted-foreground">{facts}</span>}
          <span className="line-clamp-2 text-sm leading-5">{plain(item.why)}</span>
          {(lead || diets.length > 0 || tags.length > 0 || item.unconfirmed) && (
            <span className="mt-1 flex flex-wrap gap-1.5">
              {lead && LeadIcon && (
                <Badge variant="secondary" className="h-6 px-2">
                  <LeadIcon data-icon="inline-start" />
                  {lead.value}
                </Badge>
              )}
              {diets.map((d) => (
                <Badge
                  key={d.diet}
                  variant="outline"
                  data-diet={d.diet}
                  data-level={d.level}
                  className={cn(
                    "h-6 px-2",
                    d.level === "certified" && "border-transparent bg-success/15 text-success",
                    d.level === "reported" &&
                      STRICT_DIETS.includes(d.diet) &&
                      "border-warning/40 bg-warning/10 text-warning-ink",
                  )}
                >
                  {dietName(d.diet)}
                </Badge>
              ))}
              {tags.slice(0, Math.max(0, 2 - (lead ? 1 : 0) - diets.length)).map((tag) => (
                <Badge key={tag} variant="outline" className="h-6 px-2 text-muted-foreground">
                  {tag}
                </Badge>
              ))}
              {item.unconfirmed && (
                <Badge variant="outline" className="h-6 px-2 text-muted-foreground">
                  Unconfirmed
                </Badge>
              )}
            </span>
          )}
        </span>
      </button>
    </Card>
  )
}

/** The facts a source states about a thing, each beside the claim that states it. */
function FactGrid({ facts, onCite }: { facts: VisitFact[]; onCite: (id: string) => void }) {
  if (!facts.length) return null
  return (
    <dl className="grid grid-cols-2 gap-2">
      {facts.map((fact) => {
        const Icon = FACT_ICONS[fact.kind]
        return (
          <div
            key={fact.kind}
            data-fact={fact.kind}
            className="flex flex-col gap-0.5 rounded-2xl bg-muted/60 px-3 py-2"
          >
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon className="size-3.5" />
              {VISIT_FACT_NAMES[fact.kind]}
            </dt>
            <dd className="flex items-center text-sm font-medium">
              <span className="min-w-0">{fact.value}</span>
              <CiteChip id={fact.claim} onCite={onCite} />
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

/** Everything the guide holds on one thing, opened from its row. */
function ThingDetail({
  thing,
  where,
  rentals,
  onCite,
}: {
  thing: Thing
  where?: VisitBrief["place"]
  rentals: boolean
  onCite: (id: string) => void
}) {
  const { item } = thing
  const facts = factsOf(thing)
  return (
    <div
      className="flex flex-col gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      data-detail={item.id}
    >
      {item.image && <Photo image={item.image} className="aspect-video rounded-2xl" />}
      {facts && <p className="-mt-1 text-sm text-muted-foreground">{facts}</p>}
      {thing.kind === "venue" && thing.item.diets.length > 0 && (
        <div className="flex flex-wrap gap-x-1 gap-y-2">
          {thing.item.diets.map((d) => (
            <DietBadge key={d.diet} {...d} onCite={onCite} />
          ))}
        </div>
      )}
      {!!item.tags?.length && (
        <div className="flex flex-wrap gap-1.5">
          {item.tags.map((tag) => (
            <Badge key={tag} variant="outline" className="h-6 px-2.5 text-muted-foreground">
              {tag}
            </Badge>
          ))}
        </div>
      )}
      <FactGrid facts={item.facts ?? []} onCite={onCite} />
      <Prose paragraphs={item.why} onCite={onCite} className="leading-6" />
      {thing.kind === "place" && (
        <>
          <ProsePart
            label="The history behind it"
            paragraphs={thing.item.history}
            onCite={onCite}
          />
          <ProsePart label="Visiting" paragraphs={thing.item.practical} onCite={onCite} />
        </>
      )}
      {thing.kind === "stay" && (
        <ProsePart label="Booking" paragraphs={thing.item.practical} onCite={onCite} />
      )}
      <CardFoot
        item={item}
        where={where}
        photo={undefined}
        action={
          thing.kind === "area" && rentals
            ? {
                href: rentalsUrl(item.name, where),
                label: "Search homes",
                icon: HouseIcon,
                aria: `Search homes in ${item.name}`,
              }
            : undefined
        }
      />
    </div>
  )
}

/** The map a tab's things stand on, drawn only where at least two of them have a point. */
function ThingMap({ things, label }: { things: Thing[]; label: string }) {
  const Map = useContext(VisitMap)
  const points = things.flatMap(({ item }) =>
    item.point ? [{ lat: item.point.lat, lng: item.point.lng, label: item.name }] : [],
  )
  if (!Map || points.length < 2) return null
  return (
    <div data-visit-map className="isolate overflow-hidden rounded-2xl border">
      <Map points={points} label={label} />
    </div>
  )
}

/**
 * An area to stay in as a card of the sideways strip: its picture, its name, who it suits and how
 * much of the guide stands in it, so the areas compare side by side before a hotel is picked.
 */
function AreaTile({
  area,
  counts,
  onOpen,
}: {
  area: VisitArea
  counts: string
  onOpen: () => void
}) {
  return (
    <Card size="sm" data-area={area.id} className="w-60 shrink-0 gap-0 overflow-hidden p-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-full flex-col text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {area.image ? (
          <Photo image={area.image} caption={false} className="aspect-[16/9] w-full" />
        ) : (
          <span className="flex aspect-[16/9] w-full items-center justify-center bg-muted">
            <MapPinIcon className="size-5 text-muted-foreground" />
          </span>
        )}
        <span className="flex flex-col gap-1 p-3">
          <span className="truncate font-semibold">{area.name}</span>
          {area.suits && (
            <span className="truncate text-sm text-muted-foreground">
              Good for {area.suits.toLowerCase()}
            </span>
          )}
          {counts && <span className="text-xs text-muted-foreground">{counts}</span>}
        </span>
      </button>
    </Card>
  )
}

/** One part of the guide, a tab of its own, or the parts of it nothing has been written for yet. */
type VisitTab = "overview" | "places" | "food" | "stay"
const TAB_NAMES: Record<VisitTab, string> = {
  overview: "Overview",
  places: "See",
  food: "Eat",
  stay: "Stay",
}

/**
 * One covered section of the guide: its heading over what the plugin wrote, or that heading alone
 * while it is still being written. The name comes off the registry, so the heading and the one it
 * waits under cannot drift apart.
 */
function Guide({ id, ready, children }: { id: VisitSection; ready: boolean; children: ReactNode }) {
  const name = VISIT_SECTIONS.find((section) => section.id === id)?.name ?? id
  if (!ready) return <Waiting title={name} />
  return (
    <section data-section={id} className="flex flex-col gap-4">
      <h3 className="text-lg font-semibold tracking-tight">{name}</h3>
      {children}
    </section>
  )
}

/** A tab's door on the overview: how many things it holds, over the first few of their pictures. */
function Door({
  tab,
  count,
  names,
  images,
  onOpen,
}: {
  tab: VisitTab
  count: string
  /** What the part holds, by name, so the overview reads as a contents and not a tally. */
  names: string[]
  images: VisitImage[]
  onOpen: () => void
}) {
  const Icon = tab === "places" ? LandmarkIcon : tab === "food" ? UtensilsIcon : BedDoubleIcon
  return (
    <Card size="sm" className="p-0" data-door={tab}>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full items-center gap-3 rounded-[inherit] p-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon className="size-5 text-muted-foreground" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{VISIT_SECTIONS.find((s) => s.id === tab)?.name}</span>
          <span className="truncate text-sm text-muted-foreground">{count}</span>
          <span className="line-clamp-1 text-sm">{names.join(", ")}</span>
        </span>
        <span className="flex -space-x-3">
          {images.slice(0, 3).map((image) => (
            <Photo
              key={image.url + image.alt}
              image={image}
              caption={false}
              className="size-10 rounded-full ring-2 ring-card"
            />
          ))}
        </span>
      </button>
    </Card>
  )
}

const counted = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "")

export function VisitCanvas({
  mission,
  onCite,
}: {
  mission: Mission
  onCite: (id: string) => void
}) {
  const visit = mission.outputs?.visit
  const brief = mission.visit
  const covers = brief?.covers ?? []
  const where = brief?.place
  const rentals = brief?.stay.kinds.includes("rental") ?? false
  const hidden = visit && brief ? hiddenLine(visit.hidden, brief.diets) : ""
  const [tab, setTab] = useState<VisitTab>("overview")
  const [open, setOpen] = useState<Thing>()
  const [shown, setShown] = useState<Thing>()
  const top = useRef<HTMLDivElement>(null)

  const places: Thing[] = (visit?.places ?? []).map((item) => ({ kind: "place", item }))
  const venues: Thing[] = (visit?.venues ?? []).map((item) => ({ kind: "venue", item }))
  const stays: Thing[] = (visit?.stays ?? []).map((item) => ({ kind: "stay", item }))
  const tabs: VisitTab[] = [
    "overview",
    ...(["places", "food", "stay"] as const).filter((id) => covers.includes(id)),
  ]
  const show = (next: VisitTab) => {
    setTab(next)
    top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }
  const openThing = (thing: Thing) => {
    setShown(thing)
    setOpen(thing)
  }
  // A citation in the detail opens the Sources drawer, which takes the detail's place.
  const citeFromDetail = (id: string) => {
    setOpen(undefined)
    onCite(id)
  }
  /** What of the guide stands in an area: its hotels, places to eat and places to see. */
  const inArea = (id: string) =>
    factsLine([
      counted(visit?.stays.filter((s) => s.areaId === id).length ?? 0, "hotel", "hotels"),
      counted(
        visit?.venues.filter((v) => v.areaId === id).length ?? 0,
        "place to eat",
        "places to eat",
      ),
      counted(visit?.places.filter((p) => p.areaId === id).length ?? 0, "sight", "sights"),
    ])
  const images = (things: Thing[]) => things.flatMap(({ item }) => (item.image ? [item.image] : []))

  return (
    <div className="flex flex-col gap-6">
      {tab === "overview" && visit?.cover && (
        <Photo
          image={visit.cover}
          className="-mb-2 aspect-video rounded-2xl md:aspect-[2/1] lg:aspect-[21/9]"
        />
      )}
      {brief && (
        <div className="-mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <MapPinIcon className="size-4" />
            {placeLine(brief.place)}
          </span>
          {brief.month && (
            <span className="flex items-center gap-1.5">
              <CalendarIcon className="size-4" />
              {MONTHS[brief.month - 1]}
            </span>
          )}
          {brief.diets.length > 0 && (
            <span className="flex items-center gap-1.5">
              <UtensilsIcon className="size-4" />
              {brief.diets.map(dietName).join(", ")}
            </span>
          )}
          {visit && visit.checkedAt > 0 && <span>Checked {checkedOn(visit.checkedAt)}</span>}
        </div>
      )}

      {tabs.length > 1 && (
        <div ref={top} className="scroll-mt-4">
          <ChipRow label="Parts of the guide">
            {tabs.map((id) => (
              <Chip key={id} active={tab === id} onClick={() => show(id)}>
                {TAB_NAMES[id]}
              </Chip>
            ))}
          </ChipRow>
        </div>
      )}

      {tab === "overview" && (
        <>
          {visit ? (
            <section data-glance className="flex flex-col gap-2">
              <Prose paragraphs={visit.glance} onCite={onCite} />
            </section>
          ) : (
            <Waiting title="At a glance" />
          )}
          {visit && (
            <div className="flex flex-col gap-2">
              {covers.includes("places") && visit.places.length > 0 && (
                <Door
                  tab="places"
                  count={factsLine([
                    counted(
                      visit.places.filter((p) => p.group === "city").length,
                      "in the city",
                      "in the city",
                    ),
                    counted(
                      visit.places.filter((p) => p.group === "reach").length,
                      "day trip",
                      "day trips",
                    ),
                  ])}
                  names={visit.places.map((p) => p.name)}
                  images={images(places)}
                  onOpen={() => show("places")}
                />
              )}
              {covers.includes("food") && hasFood(visit) && (
                <Door
                  tab="food"
                  count={factsLine([
                    counted(visit.dishes.length, "dish", "dishes"),
                    counted(visit.venues.length, "place to eat", "places to eat"),
                  ])}
                  names={visit.venues.map((v) => v.name)}
                  images={images(venues)}
                  onOpen={() => show("food")}
                />
              )}
              {covers.includes("stay") && (visit.areas.length > 0 || visit.stays.length > 0) && (
                <Door
                  tab="stay"
                  count={factsLine([
                    counted(visit.areas.length, "area", "areas"),
                    counted(visit.stays.length, "hotel", "hotels"),
                  ])}
                  names={[...visit.areas, ...visit.stays].map((t) => t.name)}
                  images={images(stays)}
                  onOpen={() => show("stay")}
                />
              )}
            </div>
          )}
          {covers.includes("centre") && (
            <Guide id="centre" ready={!!visit?.centre.length}>
              {visit?.centre.map((part) => (
                <div key={part.title} className="flex flex-col gap-1">
                  <h4 className="font-semibold">{part.title}</h4>
                  <Prose paragraphs={part.paragraphs} onCite={onCite} />
                </div>
              ))}
            </Guide>
          )}
        </>
      )}

      {tab === "places" && (
        <Guide id="places" ready={!!visit?.places.length}>
          <ThingMap things={places} label={`Places to visit in ${where?.name ?? "the guide"}`} />
          <Prose paragraphs={visit?.history ?? []} onCite={onCite} className="leading-6" />
          {VISIT_GROUPS.map((group) => {
            const rows = places.filter((t) => t.kind === "place" && t.item.group === group.id)
            if (!rows.length) return null
            return (
              <div key={group.id} className="flex flex-col gap-2">
                <h4 className="font-semibold">{group.name}</h4>
                {rows.map((thing) => (
                  <ThingRow key={thing.item.id} thing={thing} onOpen={() => openThing(thing)} />
                ))}
              </div>
            )
          })}
        </Guide>
      )}

      {tab === "food" && (
        <Guide id="food" ready={!!visit && hasFood(visit)}>
          {!!visit?.dishes.length && (
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Dishes to try</h4>
              <ul className="-mx-4 no-scrollbar flex gap-3 overflow-x-auto px-4">
                {visit.dishes.map((dish) => (
                  <li key={dish.name} data-dish className="flex w-40 shrink-0 flex-col gap-1.5">
                    {dish.image && (
                      <Photo
                        image={dish.image}
                        caption={false}
                        className="aspect-[4/3] rounded-xl"
                      />
                    )}
                    <span className="font-medium">{dish.name}</span>
                    <div className="text-sm leading-5 text-muted-foreground">
                      <Prose paragraphs={dish.line} onCite={onCite} className="leading-5" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!venues.length && (
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Places to eat</h4>
              <ThingMap things={venues} label={`Places to eat in ${where?.name ?? "the guide"}`} />
              {venues.map((thing) => (
                <ThingRow key={thing.item.id} thing={thing} onOpen={() => openThing(thing)} />
              ))}
            </div>
          )}
          {hidden && (
            <p data-hidden className="flex items-start gap-2 text-sm text-muted-foreground">
              <EyeOffIcon className="mt-0.5 size-4 shrink-0" />
              {hidden}
            </p>
          )}
        </Guide>
      )}

      {tab === "stay" && (
        <Guide id="stay" ready={!!visit && (visit.areas.length > 0 || visit.stays.length > 0)}>
          {!!visit?.areas.length && (
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Areas</h4>
              <ChipRow label="Areas to stay in" className="items-stretch pb-1">
                {visit.areas.map((area) => (
                  <AreaTile
                    key={area.id}
                    area={area}
                    counts={inArea(area.id)}
                    onOpen={() => openThing({ kind: "area", item: area })}
                  />
                ))}
              </ChipRow>
            </div>
          )}
          {!!stays.length && (
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Hotels</h4>
              <ThingMap things={stays} label={`Hotels in ${where?.name ?? "the guide"}`} />
              {stays.map((thing) => (
                <ThingRow key={thing.item.id} thing={thing} onOpen={() => openThing(thing)} />
              ))}
            </div>
          )}
        </Guide>
      )}

      <Popup open={!!open} onOpenChange={(next) => !next && setOpen(undefined)}>
        <PopupContent initialFocus={false}>
          <PopupHeader>
            <PopupTitle>{shown?.item.name}</PopupTitle>
          </PopupHeader>
          {shown && (
            <ThingDetail thing={shown} where={where} rentals={rentals} onCite={citeFromDetail} />
          )}
        </PopupContent>
      </Popup>
    </div>
  )
}
