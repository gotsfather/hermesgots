import { lazySurface, SURFACE_FRAME } from "@/components/openui/surface"
import type { VisitMapView } from "@/components/research-view/visit"

const MapSurface = lazySurface(
  () => import("@/components/openui/map-surface"),
  <div className={SURFACE_FRAME} aria-hidden />,
)

/** The app's map for a visit's parts: the chat's own map surface, loaded only once one is drawn. */
export const AppVisitMap: VisitMapView = ({ points, label }) => (
  <MapSurface props={{ points, summary: label }} />
)
