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
} from "lucide-react"

import { Refusal } from "@/components/banner"
import { Bot } from "@/components/bot"
import { CheckChips, SourceKinds } from "@/components/compare"
import { Bars, CiteChip, Spans } from "@/components/research"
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
import {
  DIETS,
  DIET_LEVEL_NAMES,
  MAX_PLAN_POINTS,
  MONTHS,
  STAY_BUDGETS,
  STAY_KINDS,
  STRICT_DIETS,
  VISIT_SECTIONS,
  VISIT_SOURCE_KINDS,
  approveVisit,
  checkedOn,
  confirmVisit,
  dietName,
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
  const [covers, setCovers] = useState<VisitSection[]>(
    visit?.covers ?? VISIT_SECTIONS.map((s) => s.id),
  )
  const [diets, setDiets] = useState<Diet[]>(visit?.diets ?? [])
  const [dietNote, setDietNote] = useState(visit?.dietNote ?? "")
  const [month, setMonth] = useState(visit?.month ? String(visit.month) : ANY_TIME)
  const [interests, setInterests] = useState(visit?.interests ?? "")
  const [stayKinds, setStayKinds] = useState<StayKind[]>(
    visit?.stay.kinds.length ? visit.stay.kinds : STAY_KINDS.map((k) => k.id),
  )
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
          : { kinds: [], budget: "any", note: "" },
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
  const [plan, setPlan] = useState<VisitBrief["plan"]>(
    visit?.plan ?? { centre: [], places: [], food: [], stay: [] },
  )
  const [dayTrips, setDayTrips] = useState(visit?.dayTrips === false ? "out" : "in")
  const [sources, setSources] = useState(
    mission.sources.length ? mission.sources : VISIT_SOURCE_KINDS.map((k) => k.id),
  )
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
      {covers.includes("places") && (
        <Section label="Day trips">
          <Segmented
            label="Day trips"
            options={DAY_TRIPS}
            value={dayTrips}
            onChange={setDayTrips}
          />
        </Section>
      )}
      <Section label="Sources">
        <SourceKinds value={sources} onChange={setSources} kinds={VISIT_SOURCE_KINDS} />
      </Section>
      <Button
        size="lg"
        className="h-11 rounded-full md:self-end md:px-6"
        disabled={!ready}
        onClick={async () => {
          setStarting(true)
          await refusal.write("start the research", () =>
            approveVisit(mission, { plan: kept, dayTrips: dayTrips === "in", sources }),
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

function Prose({ paragraphs, onCite }: { paragraphs: Span[][]; onCite: (id: string) => void }) {
  return paragraphs.map((paragraph, index) => (
    <p key={index} className="leading-7">
      <Spans spans={paragraph} onCite={onCite} />
    </p>
  ))
}

/** A labelled run of prose inside a card: the history behind a place, how to visit it. */
function Part({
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
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="leading-6">
          <Spans spans={paragraph} onCite={onCite} />
        </p>
      ))}
    </div>
  )
}

/** A card's foot: when its source was checked, whether it was, and the way to it on a map. */
function CardFoot({
  checkedAt,
  unconfirmed,
  maps,
  name,
  photo,
}: {
  checkedAt: number
  unconfirmed: boolean
  maps: string
  name: string
  /** A picture drawn too small to carry its own credit, credited here. */
  photo?: VisitImage
}) {
  const credit = photo && [photo.credit, photo.license].filter(Boolean).join(" · ")
  return (
    <div className="-mb-2 flex items-center gap-2 border-t pt-2">
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {unconfirmed && (
          <Badge variant="outline" className="text-muted-foreground">
            Unconfirmed
          </Badge>
        )}
        {checkedAt > 0 && <span>Checked {checkedOn(checkedAt)}</span>}
        {credit &&
          (photo.page ? (
            <a href={photo.page} target="_blank" rel="noreferrer" className="hover:underline">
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
        render={<a href={maps} target="_blank" rel="noreferrer" aria-label={`${name} on a map`} />}
      >
        <MapPinIcon data-icon="inline-start" />
        Open in Maps
      </Button>
    </div>
  )
}

/**
 * A picture with its credit over its corner. Its place is held while the bytes land, and a picture
 * that can't be read takes nothing: the card or the tile reads as it would with none.
 */
function Photo({ image, className }: { image: VisitImage; className?: string }) {
  const { ready, onLoad } = useImageReady(image.url)
  const [failed, setFailed] = useState<string>()
  if (failed === image.url) return null
  const credit = [image.credit, image.license].filter(Boolean).join(" · ")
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
        <figcaption className="absolute right-1.5 bottom-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-full bg-black/50 px-2 py-0.5 text-[11px] text-white">
          {image.page ? (
            <a
              href={image.page}
              target="_blank"
              rel="noreferrer"
              className="underline-offset-2 hover:underline"
            >
              {credit}
            </a>
          ) : (
            credit
          )}
        </figcaption>
      )}
    </figure>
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
  const facts = [place.kind, place.area, place.travel].filter(Boolean).join(" · ")
  return (
    <Card size="sm" data-place={place.id} className="has-[>figure:first-child]:pt-0">
      {place.image && <Photo image={place.image} className="aspect-video lg:aspect-[21/9]" />}
      <CardHeader>
        <CardTitle className="font-semibold">{place.name}</CardTitle>
        {facts && <CardDescription>{facts}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {place.why.map((paragraph, index) => (
          <p key={index} className="leading-6">
            <Spans spans={paragraph} onCite={onCite} />
          </p>
        ))}
        <Part label="The history behind it" paragraphs={place.history} onCite={onCite} />
        <Part label="Visiting" paragraphs={place.practical} onCite={onCite} />
        <CardFoot
          checkedAt={place.checkedAt}
          unconfirmed={place.unconfirmed}
          maps={mapsUrl(place.name, place.area, where)}
          name={place.name}
        />
      </CardContent>
    </Card>
  )
}

const LEVEL_ICONS: Record<DietLevel, typeof ShieldCheckIcon> = {
  certified: ShieldCheckIcon,
  stated: StoreIcon,
  reported: MessageSquareIcon,
}

/**
 * How a venue meets one diet, as the plugin's code decided it. Reported evidence for a diet whose
 * wrong label costs most wears the warning tone.
 */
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
  const facts = [venue.cuisine, venue.area, venue.price].filter(Boolean).join(" · ")
  return (
    <Card size="sm" data-venue={venue.id}>
      <CardHeader className="has-data-[slot=card-description]:grid-rows-[auto_1fr]">
        <CardTitle className="font-semibold">{venue.name}</CardTitle>
        {facts && <CardDescription>{facts}</CardDescription>}
        <CardAction>
          {venue.image ? (
            <Photo
              image={{ ...venue.image, credit: "", license: "" }}
              className="size-18 rounded-xl"
            />
          ) : (
            <UtensilsIcon className="size-4 text-muted-foreground" />
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {venue.diets.length > 0 && (
          <div className="flex flex-wrap gap-x-1 gap-y-2">
            {venue.diets.map((d) => (
              <DietBadge key={d.diet} {...d} onCite={onCite} />
            ))}
          </div>
        )}
        {venue.why.map((paragraph, index) => (
          <p key={index} className="leading-6">
            <Spans spans={paragraph} onCite={onCite} />
          </p>
        ))}
        <CardFoot
          checkedAt={venue.checkedAt}
          unconfirmed={venue.unconfirmed}
          maps={mapsUrl(venue.name, venue.area, where)}
          name={venue.name}
          photo={venue.image}
        />
      </CardContent>
    </Card>
  )
}

/**
 * An area to stay in. Where the visit looks for rentals the card ends on a search of that area's
 * homes, since a listing is the reader's to pick with their own dates.
 */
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
        <Prose paragraphs={area.why} onCite={onCite} />
        <div className="-mb-2 flex items-center gap-2 border-t pt-2">
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">
            {area.checkedAt > 0 && <>Checked {checkedOn(area.checkedAt)}</>}
          </span>
          {rentals && (
            <Button
              variant="ghost"
              size="lg"
              className="-mr-2 h-11 shrink-0 rounded-full px-3"
              nativeButton={false}
              render={
                <a
                  href={rentalsUrl(area.name, where)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Search homes in ${area.name}`}
                />
              }
            >
              <HouseIcon data-icon="inline-start" />
              Search homes
            </Button>
          )}
        </div>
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
  const facts = [stay.kind, stay.area, stay.price].filter(Boolean).join(" · ")
  return (
    <Card size="sm" data-stay={stay.id}>
      <CardHeader className="has-data-[slot=card-description]:grid-rows-[auto_1fr]">
        <CardTitle className="font-semibold">{stay.name}</CardTitle>
        {facts && <CardDescription>{facts}</CardDescription>}
        <CardAction>
          {stay.image ? (
            <Photo
              image={{ ...stay.image, credit: "", license: "" }}
              className="size-18 rounded-xl"
            />
          ) : (
            <BedDoubleIcon className="size-4 text-muted-foreground" />
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {stay.why.map((paragraph, index) => (
          <p key={index} className="leading-6">
            <Spans spans={paragraph} onCite={onCite} />
          </p>
        ))}
        <Part label="Booking" paragraphs={stay.practical} onCite={onCite} />
        <CardFoot
          checkedAt={stay.checkedAt}
          unconfirmed={stay.unconfirmed}
          maps={mapsUrl(stay.name, stay.area, where)}
          name={stay.name}
          photo={stay.image}
        />
      </CardContent>
    </Card>
  )
}

function Heading({ id, children }: { id: VisitSection | "glance"; children: ReactNode }) {
  return (
    <h3 id={`visit-${id}`} className="text-lg font-semibold tracking-tight">
      {children}
    </h3>
  )
}

function Waiting({ title }: { title: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-semibold tracking-tight text-muted-foreground/60">{title}</h3>
      <Bars />
    </section>
  )
}

/**
 * The visit guide as the plugin wrote it: at a glance, then each section it covers. Places and
 * venues are cards; a venue is listed only where the plugin's code found a checked passage for
 * every diet asked for, with how strong that passage is, and the venues left out are counted. While
 * it reads and writes, each covered section waits under its heading.
 */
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
  const city = visit?.places.filter((p) => p.group === "city") ?? []
  const reach = visit?.places.filter((p) => p.group === "reach") ?? []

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

      {covers.includes("centre") &&
        (visit?.centre.length ? (
          <section data-section="centre" className="flex flex-col gap-4">
            <Heading id="centre">City centre</Heading>
            {visit.centre.map((part) => (
              <div key={part.title} className="flex flex-col gap-1">
                <h4 className="font-semibold">{part.title}</h4>
                <Prose paragraphs={part.paragraphs} onCite={onCite} />
              </div>
            ))}
          </section>
        ) : (
          <Waiting title="City centre" />
        ))}

      {covers.includes("places") &&
        (visit?.places.length ? (
          <section data-section="places" className="flex flex-col gap-4">
            <Heading id="places">Places to visit</Heading>
            <Prose paragraphs={visit.background} onCite={onCite} />
            {[
              { title: "In the city", places: city },
              { title: "Within reach", places: reach },
            ].map(
              (group) =>
                group.places.length > 0 && (
                  <div key={group.title} className="flex flex-col gap-3">
                    <h4 className="font-semibold">{group.title}</h4>
                    {group.places.map((place) => (
                      <PlaceCard key={place.id} place={place} where={where} onCite={onCite} />
                    ))}
                  </div>
                ),
            )}
          </section>
        ) : (
          <Waiting title="Places to visit" />
        ))}

      {covers.includes("food") &&
        (visit && (visit.venues.length || visit.dishes.length || visit.hidden) ? (
          <section data-section="food" className="flex flex-col gap-4">
            <Heading id="food">Food</Heading>
            {visit.dishes.length > 0 && (
              <div className="flex flex-col gap-2">
                <h4 className="font-semibold">Dishes to try</h4>
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  {visit.dishes.map((dish) => (
                    <li key={dish.name} data-dish className="flex flex-col gap-1.5">
                      {dish.image && (
                        <Photo image={dish.image} className="aspect-[4/3] rounded-xl" />
                      )}
                      <span className="font-medium">{dish.name}</span>
                      <span className="text-sm leading-5 text-muted-foreground">
                        {dish.line.map((paragraph, index) => (
                          <Spans key={index} spans={paragraph} onCite={onCite} />
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {visit.venues.length > 0 && (
              <div className="flex flex-col gap-3">
                <h4 className="font-semibold">Places to eat</h4>
                {visit.venues.map((venue) => (
                  <VenueCard key={venue.id} venue={venue} where={where} onCite={onCite} />
                ))}
              </div>
            )}
            {visit.hidden > 0 && brief && brief.diets.length > 0 && (
              <p data-hidden className="flex items-start gap-2 text-sm text-muted-foreground">
                <EyeOffIcon className="mt-0.5 size-4 shrink-0" />
                {hiddenLine(visit.hidden, brief.diets)}
              </p>
            )}
          </section>
        ) : (
          <Waiting title="Food" />
        ))}

      {covers.includes("stay") &&
        (visit && (visit.areas.length || visit.stays.length) ? (
          <section data-section="stay" className="flex flex-col gap-4">
            <Heading id="stay">Where to stay</Heading>
            {visit.areas.length > 0 && (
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
            {visit.stays.length > 0 && (
              <div className="flex flex-col gap-3">
                <h4 className="font-semibold">Hotels</h4>
                {visit.stays.map((stay) => (
                  <StayCard key={stay.id} stay={stay} where={where} onCite={onCite} />
                ))}
              </div>
            )}
          </section>
        ) : (
          <Waiting title="Where to stay" />
        ))}
    </div>
  )
}
