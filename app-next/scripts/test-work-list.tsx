/**
 * A session's work list: one list without boxes, pull requests ordered and folded, done steps
 * folded with the current step highlighted, changes grouped by folder and every section left out
 * when it has nothing to show.
 */
import assert from "node:assert/strict"
import test from "node:test"

import { WorkList } from "@/components/code-parts"
import type { PullRequest } from "@/lib/project-board"
import { absent, click, find, mount } from "./component-kit"

const pr = (number: number, state: PullRequest["state"], over: Partial<PullRequest> = {}): PullRequest => ({
  repo: "gotsfather/hermesgots",
  number,
  title: `Pull ${number}`,
  state,
  checks: null,
  url: `https://github.com/gotsfather/hermesgots/pull/${number}`,
  ...over,
})

const STEPS = [
  { t: "Read the failing test", kind: "done" as const },
  { t: "Find what changed", kind: "done" as const },
  { t: "Run the sync tests", kind: "done" as const },
  { t: "Fix the cause", kind: "done" as const },
  { t: "Write a case", kind: "done" as const },
  { t: "Update the changelog", kind: "doing" as const },
  { t: "Record a demo GIF", kind: "todo" as const },
]

const CHANGES = [
  { path: "app-next/src/components/drawer.tsx", add: 96, rem: 22 },
  { path: "app-next/src/components/drawer.test.tsx", add: 28, rem: 4 },
  { path: "app-next/src/lib/spring.ts", add: 41, rem: 0 },
  { path: "android/app/src/main/MainActivity.kt", add: 9, rem: 11 },
  { path: "CHANGELOG.md", add: 6, rem: 0 },
]

const text = (selector: string) => find(selector)?.textContent ?? ""

test("the work list folds done steps, finished pull requests and groups changed files by folder", async () => {
  const prs = [
    pr(212, "open", { title: "Smoother drawer", checks: "success" }),
    pr(31, "open", {
      repo: "gotsfather/hermesgots-site",
      title: "Document the drawer",
      checks: "pending",
    }),
    pr(210, "draft", { title: "Draft drawer", url: null }),
    pr(211, "open", { title: "Failed checks", checks: "failure" }),
    pr(209, "closed", { title: "Drawer spring" }),
    pr(205, "merged", { title: "Old merged" }),
  ]
  await mount(
    <WorkList
      prs={prs}
      steps={STEPS}
      changes={CHANGES}
      helpers={["Check the Android build", "Look for other drawers"]}
      made={[{ name: "plan.md" }, { name: "drawer-before.png" }]}
      onOpenChange={() => undefined}
      onOpenMade={() => undefined}
    />,
    async () => {
      const sections = [...document.querySelectorAll("section")].map((s) => s.getAttribute("aria-label"))
      assert.deepEqual(sections, ["Pull requests", "Steps", "Changes", "Sub-agents", "Library"])

      assert.equal(find('section[aria-label="Pull requests"] h3')?.textContent, "Pull requests4 open")

      const links = [...document.querySelectorAll('section[aria-label="Pull requests"] a')]
      assert.deepEqual(
        links.map((a) => a.getAttribute("href")?.split("/").pop()),
        ["211", "212", "31", "209", "205"].slice(0, 3),
        "failed checks first, then open and draft newest first",
      )
      assert.ok(
        find(
          'a[aria-label="Pull request 212, Smoother drawer, gotsfather/hermesgots, checks passed. Opens GitHub."]',
        ),
        "a pull request row is a link whose label names the pull request",
      )
      const list = text('section[aria-label="Pull requests"]')
      assert.match(list, /#211 Failed checks/)
      assert.match(list, /Checks failed/)
      assert.match(list, /Checks running/)
      assert.match(list, /#210 Draft drawer/)
      assert.match(list, /#31 Document the drawer/)
      const draftRow = [...document.querySelectorAll('section[aria-label="Pull requests"] li')].find(
        (li) => li.textContent?.includes("#210 Draft drawer"),
      )
      assert.ok(draftRow, "the draft pull request is drawn")
      assert.equal(draftRow?.querySelector("a"), null, "no url from the host means the row is not a link")
      assert.equal(
        draftRow?.querySelector('svg[class*="lucide-external-link"]'),
        null,
        "and it has no arrow",
      )
      assert.ok(list.includes("2 closed earlier"))
      assert.ok(!list.includes("#209 Drawer spring"), "finished rows start folded")

      const fold = [...document.querySelectorAll('section[aria-label="Pull requests"] button')].find((b) =>
        b.textContent?.includes("closed earlier"),
      )
      assert.equal(fold?.getAttribute("aria-expanded"), "false")
      await click(fold ?? null)
      assert.equal(fold?.getAttribute("aria-expanded"), "true")
      assert.match(text('section[aria-label="Pull requests"]'), /#209 Drawer spring/)
      assert.match(text('section[aria-label="Pull requests"]'), /Closed/)
      assert.match(text('section[aria-label="Pull requests"]'), /Merged/)

      const steps = find('section[aria-label="Steps"]')
      assert.ok(steps, "the steps section shows")
      assert.match(steps?.textContent ?? "", /5 of 7/)
      assert.ok(find('button[aria-expanded="false"]'), "the done steps start folded")
      assert.ok(steps?.textContent?.includes("5 done"))
      assert.ok(!steps?.textContent?.includes("Read the failing test"))
      assert.ok(steps?.textContent?.includes("Update the changelog"))
      assert.ok(steps?.textContent?.includes("Record a demo GIF"))
      assert.ok(
        steps?.querySelector(".bg-primary\\/12")?.textContent?.includes("Update the changelog"),
        "the step in progress is highlighted",
      )
      const stepFold = [...(steps?.querySelectorAll("button") ?? [])].find((b) =>
        b.textContent?.includes("5 done"),
      )
      await click(stepFold ?? null)
      assert.ok(steps?.textContent?.includes("Read the failing test"), "the done steps open in place")

      assert.equal(find('section[aria-label="Changes"] h3 span:last-child')?.textContent, "+180 −37")
      const changeText = [...document.querySelectorAll('section[aria-label="Changes"] li')].map(
        (li) => li.textContent?.trim(),
      )
      assert.deepEqual(changeText.slice(0, 3), [
        "android/app/src/main/",
        "MainActivity.kt+9 −11",
        "app-next/src/components/",
      ])
      assert.ok(find('button[aria-label="Open the edits to lib/spring.ts"]'))
      assert.ok(changeText.includes("/"), "root files stand under /")
      assert.ok(changeText.includes("CHANGELOG.md+6 −0"))

      assert.match(text('section[aria-label="Sub-agents"]'), /2 working/)
      assert.match(text('section[aria-label="Library"]'), /plan\.md/)
      assert.ok(find('button[aria-label="Open plan.md"]'))
    },
  )
})

test("all done steps fold as All N done, and a list with no pull request omits that section", async () => {
  const done = STEPS.map((s) => ({ ...s, kind: "done" as const }))
  await mount(<WorkList steps={done} />, async () => {
    absent('section[aria-label="Pull request"]', "no pull request means no section")
    absent('section[aria-label="Pull requests"]')
    assert.match(text('section[aria-label="Steps"]'), /7 of 7/)
    assert.match(text('section[aria-label="Steps"]'), /All 7 done/)
    absent('section[aria-label="Changes"]')
    assert.equal(find('section[aria-label="Steps"] button')?.getAttribute("aria-expanded"), "false")
  })
})

test("finished pull requests show whole when none is live, and closed ones fold beside live ones", async () => {
  await mount(
    <WorkList prs={[pr(212, "open", { checks: "success" }), pr(209, "closed"), pr(205, "merged")]} />,
    async () => {
      const list = text('section[aria-label="Pull requests"]')
      assert.ok(list.includes("2 closed earlier"))
      assert.match(list, /#212 Pull 212/)
    },
  )
  await mount(<WorkList prs={[pr(209, "closed"), pr(205, "merged")]} />, async () => {
    const list = text('section[aria-label="Pull requests"]')
    assert.ok(!list.includes("closed earlier"), "no fold when nothing is open")
    assert.match(list, /#209 Pull 209/)
    assert.match(list, /#205 Pull 205/)
  })
})

test("Library files cap at eight rows while the heading counts all of them", async () => {
  const made = Array.from({ length: 9 }, (_, i) => ({ name: `file-${i}.md` }))
  await mount(<WorkList made={made} />, async () => {
    assert.equal(find('section[aria-label="Library"] h3')?.textContent, "Library9")
    assert.equal(document.querySelectorAll('section[aria-label="Library"] li').length, 8)
  })
})

test("every step row shares the same horizontal padding so its icon lines up", async () => {
  await mount(<WorkList steps={STEPS} />, async () => {
    const rows = [
      ...document.querySelectorAll(
        'section[aria-label="Steps"] li > button, section[aria-label="Steps"] li > span',
      ),
    ]
    const steps = rows.map((row) => row.textContent ?? "")
    assert.ok(steps.some((t) => t.includes("5 done")))
    assert.ok(steps.some((t) => t.includes("Update the changelog")))
    assert.ok(steps.some((t) => t.includes("Record a demo GIF")))
    for (const row of rows) {
      assert.ok(row.classList.contains("-mx-2"), "row pulls out by the same amount")
      assert.ok(row.classList.contains("px-2"), "and pads in by the same amount")
    }
  })
})
