import { useState, type ReactNode } from "react"
import {
  BedDoubleIcon,
  CalendarIcon,
  EyeOffIcon,
  HouseIcon,
  MapPinIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  StoreIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react"

import { Refusal } from "@/components/banner"
import { Bot } from "@/components/bot"
import { CheckChips } from "@/components/chip"
import { CiteChip, Prose, Waiting } from "@/components/research"
import { Segmented } from "@/components/segmented"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { ListEditor, Section } from "@/components/verify"
import { MONTHS } from "@/lib/format"
import {
  DIETS,
  DIET_LEVEL_NAMES,
  MAX_PLAN_POINTS,
  NO_PLAN,
  NO_STAY,
  STAY_BUDGETS,
  STAY_KINDS,
  STRICT_DIETS,
  VISIT_GROUPS,
  VISIT_SECTIONS,
  VISIT_SOURCE_KINDS,
  approveVisit,
  checkedOn,
  confirmVisit,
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
  type StayBudget,
  type StayKind,
  type VisitArea,
  type VisitBrief,
  type VisitImage,
  type VisitPlace,
  type VisitSection,
  type VisitStay,
  type VisitVenue,
} from "@/lib/research"
import { useImageReady } from "@/lib/image"
import { useRefusal } from "@/lib/use-refusal"
import { cn } from "@/lib/utils"

const ANY_TIME = "any"

/**
 * A visit's question read back: the place resolved to one town, what to cover, the diets every
 * place to eat must meet, and when and what for, all editable before anything is read.
 */
export function VisitBriefForm({ mission }: { mission: Mission }) {
  const visit = mission.visit
  const [name, setName] = useState(visit?.place.name ?? "")
  const [region, setRegion] = useState(visit?.place.region ?? "")
  const [country, setCountry] = useState(visit?.place.country ?? "")
  const [covers, setCovers] = useState<VisitSection[]>(visit?.covers ?? [])
  const [diets, setDiets] = useState<Diet[]>(visit?.diets ?? [])
  const [dietNote, setDietNote] = useState(visit?.dietNote ?? "")
  const [month, setMonth] = useState(visit?.month ? String(visit.month) : ANY_TIME)
  const [interests, setInterests] = useState(visit?.interests ?? "")
  const [stayKinds, setStayKinds] = useState<StayKind[]>(visit?.stay.kinds ?? [])
  const [budget, setBudget] = useState<StayBudget>(visit?.stay.budget ?? "any")
  const [stayNote, setStayNote] = useState(visit?.stay.note ?? "")
  const [saving, setSaving] = useState(false)
  const refusal = useRefusal(mission.id)
  const food = covers.includes("food")
  const stay = covers.includes("stay")
  const ready =
    name.trim() && country.trim() && covers.length > 0 && (!stay || stayKinds.length > 0) && !saving

  const save = async () => {
    setSaving(true)
    await refusal.write("save the brief", () =>
      confirmVisit(mission, {
        place: { name: name.trim(), region: region.trim(), country: country.trim() },
        // The order the guide reads in, whatever order they were picked.
        covers: VISIT_SECTIONS.map((s) => s.id).filter((id) => covers.includes(id)),
        diets: food ? DIETS.map((d) => d.id).filter((id) => diets.includes(id)) : [],
        dietNote: food ? dietNote.trim() : "",
        month: month === ANY_TIME ? undefined : Number(month),
        interests: interests.trim(),
        stay: stay
          ? {
              kinds: STAY_KINDS.map((k) => k.id).filter((id) => stayKinds.includes(id)),
              budget,
              note: stayNote.trim(),
            }
          : NO_STAY,
      }),
    )
    setSaving(false)
  }

  return (
    <>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-medium">Place</span>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="Place"
          className="h-11"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-2">
          <span className="text-sm font-medium">Region</span>
          <Input
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            aria-label="Region"
            className="h-11"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-2">
          <span className="text-sm font-medium">Country</span>
          <Input
            value={country}
            onChange={(event) => setCountry(event.target.value)}
            aria-label="Country"
            className="h-11"
          />
        </label>
      </div>
      <Section label="Cover">
        <CheckChips label="Cover" options={VISIT_SECTIONS} value={covers} onChange={setCovers} />
      </Section>
      {food && (
        <Section label="Dietary needs">
          <CheckChips label="Dietary needs" options={DIETS} value={diets} onChange={setDiets} />
          <Input
            value={dietNote}
            onChange={(event) => setDietNote(event.target.value)}
            placeholder="Anything else, like an allergy"
            aria-label="Other dietary needs"
            className="h-11"
          />
        </Section>
      )}
      {stay && (
        <Section label="Stay">
          <CheckChips label="Stay" options={STAY_KINDS} value={stayKinds} onChange={setStayKinds} />
          <Segmented
            label="Budget"
            options={STAY_BUDGETS}
            value={budget}
            onChange={(next) => setBudget(next as StayBudget)}
          />
          <Input
            value={stayNote}
            onChange={(event) => setStayNote(event.target.value)}
            placeholder="Anything else, like a pool or a kitchen"
            aria-label="Other stay needs"
            className="h-11"
          />
        </Section>
      )}
      <Section label="When">
        <Select
          value={month}
          items={[
            { value: ANY_TIME, label: "Any time of year" },
            ...MONTHS.map((m, i) => ({ value: String(i + 1), label: m })),
          ]}
          onValueChange={(next) => next && setMonth(next)}
        >
          <SelectTrigger className="h-11 w-full" aria-label="When">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY_TIME}>Any time of year</SelectItem>
            {MONTHS.map((m, i) => (
              <SelectItem key={m} value={String(i + 1)}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Section>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-medium">Interests</span>
        <Input
          value={interests}
          onChange={(event) => setInterests(event.target.value)}
          placeholder="Diving, ancient history"
          aria-label="Interests"
          className="h-11"
        />
      </label>
      <Refusal hold={refusal} />
      <Button
        size="lg"
        className="h-11 rounded-full md:self-end md:px-6"
        disabled={!ready}
        onClick={() => void save()}
      >
        {saving && <Spinner data-icon="inline-start" />}
        Continue
      </Button>
    </>
  )
}

const DAY_TRIPS = [
  { id: "in", label: "Up to 3 hours away" },
  { id: "out", label: "In the city only" },
]

/**
 * A visit's Scope Gate: what each covered section looks for, whether day trips count and where it
 * reads; nothing is searched until it is approved.
 */
export function VisitScopeForm({ mission, botId }: { mission: Mission; botId?: string }) {
  const visit = mission.visit
  const covers = visit?.covers ?? []
  const [plan, setPlan] = useState<VisitBrief["plan"]>(visit?.plan ?? NO_PLAN)
  const asksDayTrips = covers.includes("places")
  const [within, setWithin] = useState(visit?.dayTrips !== false)
  const [sources, setSources] = useState(mission.sources)
  const [starting, setStarting] = useState(false)
  const refusal = useRefusal(mission.id)
  const kept = Object.fromEntries(
    VISIT_SECTIONS.map((s) => [s.id, plan[s.id].filter((point) => point.trim())]),
  ) as VisitBrief["plan"]
  const ready = covers.every((id) => kept[id].length > 0) && sources.length > 0 && !starting

  return (
    <>
      <Refusal hold={refusal} />
      <h2 className="flex items-center gap-2.5 font-semibold">
        <Bot id={botId} className="size-7" />
        What I'll look for
      </h2>
      {VISIT_SECTIONS.filter((s) => covers.includes(s.id)).map((section) => (
        <Section key={section.id} label={section.name}>
          <ListEditor
            noun="point"
            items={plan[section.id]}
            least={1}
            most={MAX_PLAN_POINTS}
            onChange={(items) => setPlan({ ...plan, [section.id]: items })}
          />
        </Section>
      ))}
      {asksDayTrips && (
        <Section label="Day trips">
          <Segmented
            label="Day trips"
            options={DAY_TRIPS}
            value={within ? "in" : "out"}
            onChange={(next) => setWithin(next === "in")}
          />
        </Section>
      )}
      <Section label="Sources">
        <CheckChips
          label="Sources"
          options={VISIT_SOURCE_KINDS}
          value={sources}
          onChange={setSources}
        />
      </Section>
      <Button
        size="lg"
        className="h-11 rounded-full md:self-end md:px-6"
        disabled={!ready}
        onClick={async () => {
          setStarting(true)
          await refusal.write("start the research", () =>
            // A visit never asked about day trips posts the answer it would have given.
            approveVisit(mission, { plan: kept, dayTrips: asksDayTrips && within, sources }),
          )
          setStarting(false)
        }}
      >
        {starting && <Spinner data-icon="inline-start" />}
        Approve and start research
      </Button>
    </>
  )
}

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

/** A card's thumbnail, and the mark that stands in for it when nothing was found. */
function Thumb({ image, icon: Icon }: { image?: VisitImage; icon: LucideIcon }) {
  return (
    <CardAction>
      {image ? (
        <Photo image={image} caption={false} className="size-18 rounded-xl" />
      ) : (
        <Icon className="size-4 text-muted-foreground" />
      )}
    </CardAction>
  )
}

function PlaceCard({
  place,
  where,
  onCite,
}: {
  place: VisitPlace
  where?: VisitBrief["place"]
  onCite: (id: string) => void
}) {
  const facts = factsLine([place.kind, place.area, place.travel])
  return (
    <Card size="sm" data-place={place.id} className="has-[>figure:first-child]:pt-0">
      {place.image && <Photo image={place.image} className="aspect-video lg:aspect-[21/9]" />}
      <CardHeader>
        <CardTitle className="font-semibold">{place.name}</CardTitle>
        {facts && <CardDescription>{facts}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Prose paragraphs={place.why} onCite={onCite} className="leading-6" />
        <ProsePart label="The history behind it" paragraphs={place.history} onCite={onCite} />
        <ProsePart label="Visiting" paragraphs={place.practical} onCite={onCite} />
        <CardFoot item={place} where={where} />
      </CardContent>
    </Card>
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

function VenueCard({
  venue,
  where,
  onCite,
}: {
  venue: VisitVenue
  where?: VisitBrief["place"]
  onCite: (id: string) => void
}) {
  const facts = factsLine([venue.cuisine, venue.area, venue.price])
  return (
    <Card size="sm" data-venue={venue.id}>
      <CardHeader className="has-data-[slot=card-description]:grid-rows-[auto_1fr]">
        <CardTitle className="font-semibold">{venue.name}</CardTitle>
        {facts && <CardDescription>{facts}</CardDescription>}
        <Thumb image={venue.image} icon={UtensilsIcon} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {venue.diets.length > 0 && (
          <div className="flex flex-wrap gap-x-1 gap-y-2">
            {venue.diets.map((d) => (
              <DietBadge key={d.diet} {...d} onCite={onCite} />
            ))}
          </div>
        )}
        <Prose paragraphs={venue.why} onCite={onCite} className="leading-6" />
        <CardFoot item={venue} where={where} photo={venue.image} />
      </CardContent>
    </Card>
  )
}

function AreaCard({
  area,
  where,
  rentals,
  onCite,
}: {
  area: VisitArea
  where?: VisitBrief["place"]
  rentals: boolean
  onCite: (id: string) => void
}) {
  return (
    <Card size="sm" data-area={area.id} className="has-[>figure:first-child]:pt-0">
      {area.image && <Photo image={area.image} className="aspect-video lg:aspect-[21/9]" />}
      <CardHeader>
        <CardTitle className="font-semibold">{area.name}</CardTitle>
        {area.suits && <CardDescription>Good for {area.suits.toLowerCase()}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Prose paragraphs={area.why} onCite={onCite} className="leading-6" />
        <CardFoot
          item={area}
          where={where}
          action={
            rentals
              ? {
                  href: rentalsUrl(area.name, where),
                  label: "Search homes",
                  icon: HouseIcon,
                  aria: `Search homes in ${area.name}`,
                }
              : undefined
          }
        />
      </CardContent>
    </Card>
  )
}

function StayCard({
  stay,
  where,
  onCite,
}: {
  stay: VisitStay
  where?: VisitBrief["place"]
  onCite: (id: string) => void
}) {
  const facts = factsLine([stay.kind, stay.area, stay.price])
  return (
    <Card size="sm" data-stay={stay.id}>
      <CardHeader className="has-data-[slot=card-description]:grid-rows-[auto_1fr]">
        <CardTitle className="font-semibold">{stay.name}</CardTitle>
        {facts && <CardDescription>{facts}</CardDescription>}
        <Thumb image={stay.image} icon={BedDoubleIcon} />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Prose paragraphs={stay.why} onCite={onCite} className="leading-6" />
        <ProsePart label="Booking" paragraphs={stay.practical} onCite={onCite} />
        <CardFoot item={stay} where={where} photo={stay.image} />
      </CardContent>
    </Card>
  )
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
  const hidden = visit && brief ? hiddenLine(visit.hidden, brief.diets) : ""

  return (
    <div className="flex flex-col gap-8">
      {visit?.cover && (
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

      {visit ? (
        <section data-glance className="flex flex-col gap-2">
          <Prose paragraphs={visit.glance} onCite={onCite} />
        </section>
      ) : (
        <Waiting title="At a glance" />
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

      {covers.includes("places") && (
        <Guide id="places" ready={!!visit?.places.length}>
          <Prose paragraphs={visit?.history ?? []} onCite={onCite} />
          {VISIT_GROUPS.map((group) => {
            const places = visit?.places.filter((place) => place.group === group.id) ?? []
            if (!places.length) return null
            return (
              <div key={group.id} className="flex flex-col gap-3">
                <h4 className="font-semibold">{group.name}</h4>
                {places.map((place) => (
                  <PlaceCard key={place.id} place={place} where={where} onCite={onCite} />
                ))}
              </div>
            )
          })}
        </Guide>
      )}

      {covers.includes("food") && (
        <Guide id="food" ready={!!visit && hasFood(visit)}>
          {!!visit?.dishes.length && (
            <div className="flex flex-col gap-2">
              <h4 className="font-semibold">Dishes to try</h4>
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {visit.dishes.map((dish) => (
                  <li key={dish.name} data-dish className="flex flex-col gap-1.5">
                    {dish.image && <Photo image={dish.image} className="aspect-[4/3] rounded-xl" />}
                    <span className="font-medium">{dish.name}</span>
                    <div className="text-sm leading-5 text-muted-foreground">
                      <Prose paragraphs={dish.line} onCite={onCite} className="leading-5" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!visit?.venues.length && (
            <div className="flex flex-col gap-3">
              <h4 className="font-semibold">Places to eat</h4>
              {visit.venues.map((venue) => (
                <VenueCard key={venue.id} venue={venue} where={where} onCite={onCite} />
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

      {covers.includes("stay") && (
        <Guide id="stay" ready={!!visit && (visit.areas.length > 0 || visit.stays.length > 0)}>
          {!!visit?.areas.length && (
            <div className="flex flex-col gap-3">
              <h4 className="font-semibold">Areas</h4>
              {visit.areas.map((area) => (
                <AreaCard
                  key={area.id}
                  area={area}
                  where={where}
                  rentals={brief?.stay.kinds.includes("rental") ?? false}
                  onCite={onCite}
                />
              ))}
            </div>
          )}
          {!!visit?.stays.length && (
            <div className="flex flex-col gap-3">
              <h4 className="font-semibold">Hotels</h4>
              {visit.stays.map((stay) => (
                <StayCard key={stay.id} stay={stay} where={where} onCite={onCite} />
              ))}
            </div>
          )}
        </Guide>
      )}
    </div>
  )
}
