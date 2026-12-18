import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"

import { useDuneTokens } from "@/lib/dune-tokens"

import { LocalVoiceBar } from "./local-voice-bar"
import { DictationDune } from "./ui/dictation-dune"

const meta = {
  title: "Redesign/Atoms/Dictation Dune",
  parameters: { layout: "padded" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

function DuneDemo({ dots = false }: { dots?: boolean }) {
  const tokens = useDuneTokens()
  return (
    <div className="w-[358px]">
      <DictationDune
        demo
        look={dots ? "dots" : "glyphs"}
        color={tokens.color}
        muted={tokens.muted}
        surface={tokens.surface}
        border={tokens.border}
        buttonColor={tokens.buttonColor}
        font={tokens.font}
      />
    </div>
  )
}

function StreamingDemo() {
  const [words, setWords] = useState(["Pack", "the", "tent", "and", "the"])
  return (
    <div className="w-[358px]">
      <LocalVoiceBar
        state="listening"
        words={words}
        levels={[0.3, 0.62]}
        onCancel={() => undefined}
        onStop={() => setWords((one) => [...one, "blue"])}
        onSend={() => undefined}
      />
    </div>
  )
}

/** The shared component plays its own demo dictation, with the app's tokens. */
export const Streaming: Story = {
  render: () => <DuneDemo />,
}

/** The same mound built from dots rather than glyphs. */
export const Dots: Story = {
  render: () => <DuneDemo dots />,
}

/** The composer's panel with words already streaming in. */
export const WordsStreaming: Story = {
  render: () => <StreamingDemo />,
}

/** While the phone finishes the take the same panel says it is writing the words down. */
export const WritingDown: Story = {
  render: () => (
    <div className="w-[358px]">
      <LocalVoiceBar
        state="hearing"
        words={["Pack", "the", "tent", "and", "the", "blue", "kettle"]}
        onCancel={() => undefined}
        onStop={() => undefined}
        onSend={() => undefined}
      />
    </div>
  ),
}
