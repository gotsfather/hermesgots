/** Real routes still acknowledge destinations this build has not implemented. */
import { SearchIcon } from "lucide-react"
import { PageTitle } from "@/components/page-frame"
import { hubPlace, type HubPlaceId } from "@/components/places"

export function UnbuiltPage({ page }: { page: HubPlaceId | "search" }) {
  if (page !== "search")
    return <PageTitle title={hubPlace(page).name} sub="Not in this build yet." />
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 py-12 text-center">
      <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-(--hub-soft) text-(--hub-fg)">
        <SearchIcon aria-hidden className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">Search</h1>
      <p className="text-[15px] text-muted-foreground">Not in this build yet.</p>
    </div>
  )
}
