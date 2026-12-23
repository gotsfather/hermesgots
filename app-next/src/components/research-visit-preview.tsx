/** The live MissionPage and Sheets, with the existing mock travel guide for Storybook. */
import { useRef, useState } from "react"
import { cardOf, contentOf, missionOf } from "@/lib/research-plan"
import { BOTS } from "./bots"
import { HubScope } from "./hub-scope"
import { PageFrame } from "./page-frame"
import { MissionPage, Sheets, type Sheet } from "./research-pages"
import { useDevice } from "./responsive"
import { VISIT_EXAMPLE } from "./research-visit-example"
import { Toast } from "./hub"

export type VisitStart = "visit" | "visit-overview" | "visit-see" | "visit-eat" | "visit-stay"
const host = missionOf(VISIT_EXAMPLE)!
const mission = cardOf(host, BOTS[0].id, VISIT_EXAMPLE.updated_at)
const content = contentOf(host, VISIT_EXAMPLE.updated_at)
const guide = content.visitGuide!
const images = [guide.cover, ...guide.cards.map((c) => c.image)]
for (const image of images) if (image) image.url = "/visit-example/" + image.url.split("/").at(-1)
for (const src of Object.values(content.src)) delete src.url

export function VisitPreview({ start, onBack }: { start: VisitStart; onBack: () => void }) {
  const phone = useDevice() === "phone"
  const [sheet, setSheet] = useState<Sheet>("")
  const [claim, setClaim] = useState("")
  const [toast, setToast] = useState("")
  const menu = useRef<HTMLElement | null>(null)
  const shown = start === "visit" ? { ...content, visitGuide: undefined } : content
  const page = (
    <MissionPage
      m={mission}
      c={shown}
      coin={BOTS[0]}
      view={{
        tab: "Visit guide",
        revs: [],
        made: ["Visit guide"],
        making: "",
        picked: {},
        missed: false,
        visitMode:
          start === "visit-see"
            ? "See"
            : start === "visit-eat"
              ? "Eat"
              : start === "visit-stay"
                ? "Stay"
                : "Overview",
      }}
      act={{
        onTab: () => {},
        onPick: () => {},
        onMake: () => {},
        onBack,
        onRetry: () => {},
        onSource: () => setToast("Illustrative source"),
        onExternalLink: () => setToast("Opens a map or search in the app"),
        onSheet: setSheet,
        onMenu: (button) => {
          menu.current = button
          setSheet("menu")
        },
        onClaim: (id) => {
          setClaim(id)
          setSheet("claim")
        },
      }}
    />
  )
  const over = (
    <>
      <Sheets
        m={mission}
        c={shown}
        sheet={sheet}
        claimId={claim}
        share={{ days: 7, incl: false, include: "", links: [], change: () => {}, copy: () => {} }}
        missed={{ on: false, sugg: [], room: 0, picks: {}, text: "", change: () => {} }}
        rewrite={false}
        act={{
          menu,
          onSheet: setSheet,
          onMore: () => {},
          onCopy: () => {
            setSheet("")
            setToast("Example guide")
          },
          onSource: () => setToast("Illustrative source"),
          onDelete: () => setSheet(""),
        }}
      />
      {toast && <Toast>{toast}</Toast>}
    </>
  )
  return phone ? (
    <HubScope bot={BOTS[0]} className="relative size-full bg-background text-foreground">
      <div className="size-full overflow-y-auto">{page}</div>
      {over}
    </HubScope>
  ) : (
    <PageFrame place="research" bot={BOTS[0]} over={over}>
      {page}
    </PageFrame>
  )
}
