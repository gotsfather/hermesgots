import { ListIcon } from "lucide-react"
import { SheetRow } from "./sheets"

export function ResearchReferencesRow({
  checked,
  onToggle,
}: {
  checked: boolean
  onToggle: () => void
}) {
  return (
    <SheetRow
      icon={ListIcon}
      title="Show references"
      sub="All research missions"
      checked={checked}
      onClick={onToggle}
    />
  )
}
