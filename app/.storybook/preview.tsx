import type { Decorator, Preview } from "@storybook/react-vite"
import { useEffect } from "react"

import "../src/index.css"

/** The app's two modes are one class on the root, as next-themes sets it. */
const withMode: Decorator = function WithMode(Story, context) {
  const mode = context.globals.mode === "dark" ? "dark" : "light"
  useEffect(() => {
    document.documentElement.classList.toggle("dark", mode === "dark")
  }, [mode])
  return (
    <div className="bg-background p-4 text-foreground">
      <Story />
    </div>
  )
}

const preview: Preview = {
  decorators: [withMode],
  globalTypes: {
    mode: {
      description: "Colour mode",
      toolbar: {
        title: "Mode",
        icon: "circlehollow",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { mode: "light" },
  parameters: {
    layout: "fullscreen",
    backgrounds: { disable: true },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    // The sidebar reads as a design system: the ladder first, then the app's own pieces, one feature
    // at a time. Storybook parses this list out of the source, so it cannot be imported from
    // `src/stories/taxonomy.ts`, which says which tier each story file sits in;
    // `scripts/test-storybook-taxonomy.mjs` holds the two together.
    options: {
      storySort: {
        method: "alphabetical",
        order: [
          "Foundations",
          "Atoms",
          "Molecules",
          "App",
          "Redesign",
          ["Foundation", "Atoms", "Molecules", "Screens"],
        ],
      },
    },
  },
}

export default preview
