import { prLook } from "@/components/chat/pr-look"
import { PickRow } from "@/components/pick-row"
import type { PullRequestRef } from "@/lib/db"
import { openExternal } from "@/lib/native"
import { cn } from "@/lib/utils"

/**
 * A pull request as a row the two lists that carry one draw: the state's disc as its mark, the title,
 * then the state word, the number and the repo on the muted line. In a chat's Outputs drawer it is a
 * pick — it goes somewhere rather than choosing, so it draws the chevron and no tick — while on a
 * project's Pull requests tab it is a list row, wearing the 40px disc a Code row wears and pointing
 * nowhere: the chevron would say a row opens a place, and this one only opens GitHub.
 */
export function PrRow({
  pr,
  density = "pick",
}: {
  pr: PullRequestRef
  /** The row it stands in: the pick list's, or the list row a project's tab draws. */
  density?: "pick" | "list"
}) {
  const look = prLook(pr)
  const Icon = look.icon
  const list = density === "list"
  return (
    <PickRow
      markColumn={list ? "list" : "pick"}
      chevron={!list}
      leading={
        <span
          className={cn(
            "flex items-center justify-center",
            list ? "size-10 rounded-full" : "size-8 rounded-xl",
            look.className,
          )}
        >
          <Icon
            className={cn(list ? "size-5" : "size-4", look.spin && "motion-safe:animate-spin")}
          />
        </span>
      }
      title={<span className="truncate font-medium">{pr.title || `#${pr.number}`}</span>}
      line={
        <>
          <span className={look.text}>{look.label[0].toUpperCase() + look.label.slice(1)}</span>
          {` · #${pr.number} · ${pr.repo}`}
        </>
      }
      label={`Pull request ${pr.number} in ${pr.repo}, ${look.label}`}
      disabled={!pr.url}
      onPick={() => pr.url && openExternal(pr.url)}
    />
  )
}
