import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { LocalWidgetLayout } from "./local-widget-layout"
import { WidgetFace } from "./canvas-parts"
import { widgetLayoutOf, type WidgetLayout } from "@/lib/widget-layout"
import type { WidgetSize } from "@/lib/widget-sizes"
import type { CanvasDoc } from "@/lib/canvas-bridge"

const meta = {
  title: "Redesign/Molecules/Local Widgets",
  parameters: { layout: "fullscreen" },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
const docs: CanvasDoc[] = [35, 56, 28, 61, 72, 48, 85].map((amount, i) => ({
  collection: "expenses",
  id: String(i),
  at: i,
  doc: {
    amount,
    name: ["Groceries", "Fuel", "Coffee", "Dinner", "Train", "Groceries", "Market"][i],
  },
}))
const finance = widgetLayoutOf({
  version: 1,
  title: "Spending tracker",
  accent: "violet",
  blocks: [
    {
      type: "metric",
      label: "Tracked spending",
      value: { op: "sum", collection: "expenses", field: "amount" },
      suffix: "EUR",
    },
    {
      type: "sparkline",
      label: "Recent amounts",
      collection: "expenses",
      field: "amount",
      limit: 7,
    },
    {
      type: "progress",
      label: "Budget used",
      value: { op: "sum", collection: "expenses", field: "amount" },
      total: 600,
    },
    { type: "list", label: "Recent expenses", collection: "expenses", field: "name", limit: 4 },
  ],
})!
const habits = widgetLayoutOf({
  version: 1,
  title: "Habit tracker",
  accent: "teal",
  blocks: [
    { type: "progress", label: "Today", value: { op: "count", collection: "checks" }, total: 5 },
    { type: "list", label: "Completed", collection: "checks", field: "name", limit: 3 },
    {
      type: "metric",
      label: "Minutes",
      value: { op: "sum", collection: "checks", field: "minutes" },
      suffix: "min",
    },
  ],
})!
const checkins: CanvasDoc[] = [
  { collection: "checks", id: "walk", at: 1, doc: { name: "Walk", minutes: 30 } },
  { collection: "checks", id: "read", at: 2, doc: { name: "Read", minutes: 20 } },
  { collection: "checks", id: "learn", at: 3, doc: { name: "Learn", minutes: 25 } },
]
function Example({
  layout,
  documents,
  mode,
}: {
  layout: WidgetLayout
  documents: CanvasDoc[]
  mode: "light" | "dark"
}) {
  const [partial, setPartial] = useState(false)
  const [rows, setRows] = useState(documents)
  return (
    <div className="min-h-dvh bg-background p-4 text-foreground sm:p-8">
      <h1 className="mb-1 text-xl font-semibold">{layout.title}</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Rendered from saved documents, not a server image.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          className="rounded-full border px-4 py-2 text-sm"
          onClick={() =>
            setRows((r) => [...r, { ...documents[0], id: `new-${r.length}`, at: r.length + 1 }])
          }
        >
          Add a record
        </button>
        <button
          className="rounded-full border px-4 py-2 text-sm"
          onClick={() => setPartial((p) => !p)}
        >
          {partial ? "Complete data" : "Partial data"}
        </button>
      </div>
      <div className="flex flex-wrap items-start gap-4 overflow-x-auto pb-2">
        {(["2x2", "4x2", "4x4"] as WidgetSize[]).map((size) => (
          <div key={size}>
            <p className="mb-2 text-xs text-muted-foreground">{size}</p>
            <WidgetFace size={size}>
              <LocalWidgetLayout
                layout={layout}
                documents={rows}
                partial={partial}
                size={size}
                mode={mode}
              />
            </WidgetFace>
          </div>
        ))}
      </div>
    </div>
  )
}
export const Spending: Story = {
  render: (_, context) => (
    <Example
      layout={finance}
      documents={docs}
      mode={context.globals.mode === "dark" ? "dark" : "light"}
    />
  ),
}
export const Habits: Story = {
  render: (_, context) => (
    <Example
      layout={habits}
      documents={checkins}
      mode={context.globals.mode === "dark" ? "dark" : "light"}
    />
  ),
}
