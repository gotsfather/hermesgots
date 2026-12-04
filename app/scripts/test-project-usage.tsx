/**
 * A project's usage sheet draws two sections plainly: the numbers the sheet opens on, and the split
 * by kind of token. "This project" is gone, so the stats speak for themselves; the token bar stands
 * under the Breakdown heading rather than after the stats, and neither that heading nor a kind row
 * draws a hairline — the stats grid keeps its own. Breakdown and Sessions wear one class, so the
 * two headings cannot drift apart again.
 *
 * Mounted over a faked `/usage` answer, because the claim is what the sheet draws rather than how
 * the project page opens it. The bar's place is read off the DOM's own order: a DOM without layout
 * has no geometry to measure, so the sweep reads the sheet's shape at a real width.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { ProjectUsageView } from "@/components/project-usage"
import type { HermesProject } from "@/lib/hermes"

import { carries, connection, mount, projectHost, until, wordsOf } from "./component-kit.tsx"

const project: HermesProject = {
  id: "p_usage",
  name: "Maze",
  description: "A maze to solve",
  createdAt: 1,
  status: "ready",
  archived: false,
  folders: [{ path: "/hermes/projects/p_usage/maze", label: "maze", git: true, repo: "mock-user/maze" }],
}

/** The headings the sheet draws, in the order it draws them. */
const headings = () => [...document.querySelectorAll("h3")]
const heading = (name: string) => headings().find((one) => wordsOf(one) === name) ?? null

/** The row a kind is drawn on: the cell's own parent, which is the row that could wear a hairline. */
const kindRow = (name: string) => {
  const term = [...document.querySelectorAll("dt")].find((one) => wordsOf(one) === name)
  return term?.parentElement ?? null
}

test("the usage sheet draws the numbers, then the breakdown under its own bar", async () => {
  const config = connection("project-usage")
  // A project whose sessions used tokens of every kind, and one thread, so both sections and the
  // bar between them are drawn.
  projectHost({
    host: "project-usage",
    usage: {
      sessions: 3,
      input_tokens: 3000,
      output_tokens: 1200,
      cache_read_tokens: 4800,
      cache_write_tokens: 1000,
      cost_usd: 0.42,
      threads: [
        {
          id: "s_usage",
          title: "A session in the project",
          last_active: 1_780_000_000,
          models: [
            {
              model: "claude-sonnet-4-5",
              input_tokens: 3000,
              output_tokens: 1200,
              cache_read_tokens: 4800,
              cache_write_tokens: 1000,
            },
          ],
        },
      ],
    },
  })

  await mount(<ProjectUsageView config={config} project={project} />, async () => {
    await until(() => Boolean(heading("Breakdown")), "the Breakdown heading")

    assert.ok(
      !headings().some((one) => wordsOf(one) === "This project"),
      "the sheet opens on its numbers, with no project line above them",
    )

    const bar = document.querySelector('[role="img"]')
    assert.ok(bar, "the token bar is drawn")
    assert.equal(
      wordsOf(bar?.previousElementSibling ?? null),
      "Breakdown",
      "the bar follows the Breakdown heading",
    )
    assert.ok(
      wordsOf(bar?.nextElementSibling ?? null).startsWith("Input"),
      "and stands above the first kind row",
    )

    const breakdown = heading("Breakdown")
    assert.ok(!carries(breakdown, "border-b"), "Breakdown draws no hairline")
    for (const kind of ["Input", "Output", "Cache write", "Cache read"]) {
      assert.ok(kindRow(kind), `the ${kind} row is drawn`)
      assert.ok(!carries(kindRow(kind), "border-b"), `${kind} draws no hairline`)
    }
    assert.ok(
      carries(kindRow("Sessions"), "border-b"),
      "the stats grid keeps its own rule",
    )

    assert.equal(
      breakdown?.getAttribute("class"),
      heading("Sessions")?.getAttribute("class"),
      "Breakdown and Sessions are the same heading, styled in one place",
    )
  })
})
