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

import { CiteChip, Prose, Waiting } from "@/components/research-view/common"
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
  type VisitStay,
  type VisitVenue,
} from "@/lib/research-model"
import { useImageReady } from "@/lib/image"
import { cn } from "@/lib/utils"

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
