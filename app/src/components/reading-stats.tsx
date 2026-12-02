import { Caption, Group, RowText, rowClass } from "@/components/settings-chrome"
import {
  THING_KINDS,
  VISIT_SECTIONS,
  type Diagnostics,
  type Mission,
  type ThingKind,
  type VisitSection,
  pastScope,
} from "@/lib/research"

/** The section a kind of named thing is read for, so a visit lists only the kinds it covers. */
const THING_SECTION: Record<ThingKind, VisitSection> = {
  place: "places",
  venue: "food",
  dish: "food",
  area: "stay",
  hotel: "stay",
}

/**
 * Whether a mission has stats worth opening: a researcher has read for it. The plugin sends none for
 * a type it reads itself, so the type needs no test of its own here.
 */
export function hasReadingStats(
  mission: Mission,
): mission is Mission & { diagnostics: Diagnostics } {
  return Boolean(mission.diagnostics) && pastScope(mission)
}

function Stat({ title, value }: { title: string; value: string | number }) {
  return (
    <div className={rowClass}>
      <RowText title={title} subtitle={<span className="text-primary">{value}</span>} />
    </div>
  )
}

/**
 * What a mission's reading did, as its plugin counted it: the searches, the claims against the
 * ledger's cap, how many were checked and what was refused or couldn't be read, and for a visit the
 * claims per section, what was found and how many places to eat the diet rule hid.
 */
export function ReadingStats({ mission }: { mission: Mission & { diagnostics: Diagnostics } }) {
  const stats = mission.diagnostics
  const covers = mission.visit?.covers ?? []
  const kinds = THING_KINDS.flatMap((kind) => {
    const found = stats.things?.[kind.id]
    const shown =
      found !== undefined &&
      covers.includes(THING_SECTION[kind.id]) &&
      (kind.id !== "hotel" || mission.visit?.stay.kinds.includes("hotel"))
    return shown ? [{ ...kind, found }] : []
  })
  return (
    <div className="flex flex-col gap-2 px-4 pb-6">
      <Caption>Reading</Caption>
      <Group>
        <Stat title="Searches" value={stats.searches} />
        <Stat title="Claims" value={`${stats.claims} of ${stats.cap}`} />
        <Stat title="Checked against their page" value={stats.checked} />
        <Stat title="Kept unchecked" value={stats.claims - stats.checked} />
        <Stat title="Passages refused" value={stats.refused} />
        <Stat title="Pages that couldn't be read" value={stats.unreadable} />
      </Group>
      {stats.sections && covers.length > 0 && (
        <>
          <Caption>Claims by section</Caption>
          <Group>
            {VISIT_SECTIONS.filter((s) => covers.includes(s.id)).map((section) => (
              <Stat
                key={section.id}
                title={section.name}
                value={stats.sections?.[section.id] ?? 0}
              />
            ))}
          </Group>
        </>
      )}
      {kinds.length > 0 && (
        <>
          <Caption>Found</Caption>
          <Group>
            {kinds.map((kind) => (
              <Stat key={kind.id} title={kind.name} value={kind.found} />
            ))}
            {Boolean(mission.visit?.diets.length) && stats.hidden !== undefined && (
              <Stat title="Places to eat hidden by the diet rule" value={stats.hidden} />
            )}
          </Group>
        </>
      )}
    </div>
  )
}
