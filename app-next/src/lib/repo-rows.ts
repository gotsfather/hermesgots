/**
 * How a new code session's repository pills break into rows: sorted pills of different widths flow
 * into balanced, centred rows instead of a greedy wrap that leaves one pill alone under a full row.
 * `balancedRows` picks the order-preserving partition whose rows are nearest the column's width
 * (fewest and fullest rows, so four pins become 2 + 2 when they fit), with a centred 1 + 2 + 1
 * diamond as the fallback for four when no two pairs fit; before widths are known (or with none to
 * measure) `fallbackRows` splits them into rows of at most three, evenly. Import-free so the unit
 * tier can test it.
 */

/** The most pills a row holds before another row is started, for the count-only fallback. */
const MOST_PER_FALLBACK_ROW = 3

/** A pill's own width, or the column's width while measurements are not in yet. */
function rowWidth(widths: readonly number[], start: number, count: number, gap: number): number {
  let width = 0
  for (let i = start; i < start + count; i++) width += widths[i] as number
  return width + gap * (count - 1)
}

function fits(
  widths: readonly number[],
  start: number,
  count: number,
  available: number,
  gap: number,
): boolean {
  // One pill alone always has a row: CSS truncates it to the column rather than overflowing.
  return count === 1 || rowWidth(widths, start, count, gap) <= available + 0.01
}

/** Equal-cost rows put the fuller row on top, so five pills read 3 + 2 rather than 2 + 3. */
function fullerOnTop(one: readonly number[], two: readonly number[]): boolean {
  for (let i = 0; i < Math.min(one.length, two.length); i++) {
    const diff = (one[i] as number) - (two[i] as number)
    if (diff !== 0) return diff > 0
  }
  return one.length < two.length
}

/**
 * Row counts, in order, for the pills with these widths in this column width: equal-count rows
 * where they fit (four as 2 + 2, five as 3 + 2), one row when all fit, and a centred 1 + 2 + 1
 * fallback for four when no pair of pairs fits. With no usable widths it falls back to equal rows
 * of at most three.
 */
export function balancedRows(
  widths: readonly number[],
  available: number,
  gap: number,
): number[] {
  const n = widths.length
  if (n === 0) return []
  if (n === 1) return [1]
  if (available <= 0 || widths.some((w) => !(w > 0))) return fallbackRows(n)
  if (fits(widths, 0, n, available, gap)) return [n]

  if (n === 4) {
    if (
      fits(widths, 0, 2, available, gap) &&
      fits(widths, 2, 2, available, gap)
    ) {
      return [2, 2]
    }
    if (
      fits(widths, 0, 1, available, gap) &&
      fits(widths, 1, 2, available, gap) &&
      fits(widths, 3, 1, available, gap)
    ) {
      return [1, 2, 1]
    }
  }

  // Dynamic program over prefixes: the cheapest raggedness, then the fewer rows.
  type Best = { cost: number; rows: number; plan: number[] }
  const best: (Best | undefined)[] = Array.from({ length: n + 1 })
  best[0] = { cost: 0, rows: 0, plan: [] }
  for (let end = 1; end <= n; end++) {
    for (let start = 0; start < end; start++) {
      const count = end - start
      const before = best[start]
      if (!before || !fits(widths, start, count, available, gap)) continue
      const slack = Math.max(0, available - rowWidth(widths, start, count, gap))
      const candidate: Best = {
        cost: before.cost + slack * slack,
        rows: before.rows + 1,
        plan: [...before.plan, count],
      }
      const held = best[end]
      const takes =
        !held ||
        candidate.cost < held.cost - 0.01 ||
        (Math.abs(candidate.cost - held.cost) <= 0.01 &&
          (candidate.rows < held.rows ||
            (candidate.rows === held.rows && fullerOnTop(candidate.plan, held.plan))))
      if (takes) best[end] = candidate
    }
  }
  return best[n]?.plan ?? fallbackRows(n)
}

/** Equal rows of at most three pills: four as 2 + 2, five as 3 + 2, six as 3 + 3, seven as 3 + 2 + 2. */
export function fallbackRows(count: number): number[] {
  if (count <= 0) return []
  const rows = Math.max(1, Math.ceil(count / MOST_PER_FALLBACK_ROW))
  const base = Math.floor(count / rows)
  const extra = count % rows
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0))
}

/** Splits a list into rows of the given counts, in order. */
export function groupRows<T>(items: readonly T[], counts: readonly number[]): T[][] {
  const rows: T[][] = []
  let at = 0
  for (const count of counts) {
    rows.push(items.slice(at, at + count))
    at += count
  }
  return rows
}
