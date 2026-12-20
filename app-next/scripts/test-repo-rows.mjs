/** The repository pills' rows: balanced order-preserving splits, with a 1+2+1 fallback for four. */
import assert from "node:assert/strict"
import test from "node:test"

import { balancedRows, fallbackRows, groupRows } from "../src/lib/repo-rows.ts"

const GAP = 6

test("four pills split 2 + 2 when both pairs fit the column", () => {
  // Compact mock pills: 149, 147, 170, 178 in a 358 phone column.
  assert.deepEqual(balancedRows([149, 147, 170, 178], 358, GAP), [2, 2])
  // On a 672 tablet column all four fit on one centred row.
  assert.deepEqual(balancedRows([149, 147, 170, 178], 672, GAP), [4])
})

test("four pills fall back to a centred 1 + 2 + 1 diamond when no two pairs fit", () => {
  // Before compaction, the second pair (372 with gaps) overflows a 358 phone column.
  assert.deepEqual(balancedRows([159, 157, 186, 178], 358, GAP), [1, 2, 1])
  // When even the middle pair cannot fit, the splitter still returns a feasible order.
  const plan = balancedRows([200, 200, 200, 200], 340, GAP)
  assert.deepEqual(plan, [1, 1, 1, 1])
})

test("odd counts split as evenly as their widths allow", () => {
  assert.deepEqual(balancedRows([60, 60, 60, 60, 60], 230, GAP), [3, 2])
  assert.deepEqual(balancedRows([100, 100, 100, 100, 100, 100], 230, GAP), [2, 2, 2])
  assert.deepEqual(balancedRows([100, 100, 100], 312, GAP), [3])
  assert.deepEqual(balancedRows([100, 100], 210, GAP), [2])
  assert.deepEqual(balancedRows([100, 100], 200, GAP), [1, 1])
})

test("without measurements the counts fall back to equal rows of at most three", () => {
  assert.deepEqual(fallbackRows(0), [])
  assert.deepEqual(fallbackRows(1), [1])
  assert.deepEqual(fallbackRows(2), [2])
  assert.deepEqual(fallbackRows(3), [3])
  assert.deepEqual(fallbackRows(4), [2, 2])
  assert.deepEqual(fallbackRows(5), [3, 2])
  assert.deepEqual(fallbackRows(6), [3, 3])
  assert.deepEqual(fallbackRows(7), [3, 2, 2])
  assert.deepEqual(balancedRows(Array(4).fill(0), 358, GAP), [2, 2])
  assert.deepEqual(balancedRows([149, 147, 170, 178], 0, GAP), [2, 2])
})

test("pills are grouped into rows in their sorted order", () => {
  const names = ["docs", "gots", "gots-app", "website"]
  assert.deepEqual(groupRows(names, [2, 2]), [
    ["docs", "gots"],
    ["gots-app", "website"],
  ])
  assert.deepEqual(groupRows(names, [1, 2, 1]), [["docs"], ["gots", "gots-app"], ["website"]])
})
