/** How the picker's flat list orders itself. Unknown values keep A to Z order after the rest. */
export type ModelSort = "name" | "price" | "context" | "benchlm"

export const MODEL_SORTS: { key: ModelSort; label: string; short: string; dir: string }[] = [
  { key: "name", label: "Name", short: "Name", dir: "A to Z" },
  { key: "price", label: "Price", short: "Price", dir: "Cheapest" },
  { key: "context", label: "Context", short: "Context", dir: "Largest" },
  { key: "benchlm", label: "BenchLM score", short: "BenchLM", dir: "Highest" },
]

export interface SortFacts {
  cost?: number
  context?: number
  score?: number
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

export function sortModels<T>(
  items: T[],
  sort: ModelSort,
  name: (item: T) => string,
  facts: (item: T) => SortFacts,
): T[] {
  const named = (a: T, b: T) => byName.compare(name(a), name(b))
  if (sort === "name") return [...items].sort(named)
  const value = (item: T) => {
    const f = facts(item)
    return sort === "price" ? f.cost : sort === "context" ? f.context : f.score
  }
  const dir = sort === "price" ? 1 : -1
  const known = items.filter((item) => value(item) !== undefined)
  const rest = items.filter((item) => value(item) === undefined)
  known.sort((a, b) => dir * (value(a)! - value(b)!) || named(a, b))
  return [...known, ...rest.sort(named)]
}
