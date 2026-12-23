/**
 * Canvas in Lineup: your board of widgets, then every bot's canvases, each wearing its bot's face.
 * The bot on the send button makes the next one; a Gallery canvas asks which bot gets it.
 */
import { PlusIcon } from "lucide-react"
import { Fragment, useRef, useState, type ReactNode } from "react"

import { stage, type Staged } from "@/chat-next/attach"
import { BotMenu } from "@/components/bot-menu"
import type { Bot } from "@/components/bots"
import { STARTERS, leadParts, shownCanvases, type ListFilter } from "@/components/canvas-data"
import { CanvasHome, CanvasStartSheet } from "@/components/canvas-pages"
import {
  Gather,
  InSlot,
  LineupWide,
  PlaceBox,
  boardOf,
  together,
  type Gathered,
} from "@/components/lineup-gather"
import {
  LineupSub,
  allAway,
  subParts,
  useFaceChoice,
  type LineupPlaceProps,
} from "@/components/lineup-parts"
import { PageSheet, PageTitle } from "@/components/page-frame"
import { Presence } from "@/components/presence"
import { useStartChoice } from "@/components/start-box"
import { useBoard } from "@/lib/canvas-board"
import { tell } from "@/lib/tell"
import { CANVAS_CHOICES, useCanvasPlace, type CanvasBoard } from "./canvas-place"

interface With {
  bots: Bot[]
  openIn: LineupPlaceProps["openIn"]
}

function CanvasOf({
  bot,
  with: { bots, openIn },
  children,
}: {
  bot: Bot
  with: With
  children: (board: CanvasBoard) => ReactNode
}) {
  const none = () => undefined
  const place = useCanvasPlace(bot, {
    onScreen: true,
    homeRow: true,
    lineup: true,
    bots,
    onOpen: (id) => id && openIn(bot.id, `canvas/${encodeURIComponent(id)}`),
    onOther: (other, id) => openIn(other, `canvas/${encodeURIComponent(id)}`),
    onBack: none,
    onSearch: none,
  })
  return children(place.handOn())
}

export function LineupCanvas(props: LineupPlaceProps) {
  return (
    <Gather bots={props.bots} one={CanvasOf} with={{ bots: props.bots, openIn: props.openIn }}>
      {(boards) => <Page {...props} boards={boards} />}
    </Gather>
  )
}

function Page({
  bots,
  top,
  slots,
  boards,
}: LineupPlaceProps & { boards: Gathered<CanvasBoard>[] }) {
  const widgets = useBoard().length
  const able = bots.filter((b) => boardOf(boards, b)?.able)
  const faces = useFaceChoice(able)
  const [filter, setFilter] = useState<ListFilter>("all")
  const [kind, setKind] = useStartChoice("lineup", "canvas", CANVAS_CHOICES)
  const [text, setText] = useState("")
  const [files, setFiles] = useState<Staged[]>([])
  const [sheet, setSheet] = useState<"" | "start" | "gallery">("")
  const picker = useRef<HTMLInputElement>(null)
  const addFiles = (picked: File[]) => {
    const next = stage(files, picked)
    setFiles(next.staged)
    for (const refusal of next.refusals) tell(refusal)
  }

  const cards = together(boards, (b) => b.cards)
  const nodes = new Map(cards.map((c) => [c.canvas, c.node]))
  const views = cards.map((c) => c.canvas)
  const settled = boards.every(({ board }) => board.settled)
  const galleries = able.filter((b) => boardOf(boards, b)?.onGallery)

  if (!views.length && allAway(bots))
    return (
      <LineupWide
        top={top(<PageTitle title="Canvas" sub={<LineupSub bots={bots} parts={[]} />} />)}
      >
        {null}
      </LineupWide>
    )
  return (
    <>
      <CanvasHome
        inHub
        title="Canvas"
        top={top}
        botName="a bot"
        loading={!settled && !views.length}
        lead={subParts(bots, leadParts(views, widgets))}
        board={boards[0]?.board.board}
        filter={filter}
        onFilter={setFilter}
        counts={{
          building: views.filter((c) => c.build && !c.archived).length,
          archived: views.filter((c) => c.archived).length,
        }}
        cards={shownCanvases(views, filter).map((c) => (
          <Fragment key={`${c.bot}/${c.id}`}>{nodes.get(c)}</Fragment>
        ))}
        empty={!views.length}
        onGallery={galleries.length ? () => setSheet("gallery") : undefined}
      />
      <InSlot slot={slots.dock}>
        {able.length > 0 && (
          <PlaceBox
            faces={faces}
            choices={CANVAS_CHOICES}
            value={kind}
            onChoice={setKind}
            text={text}
            onText={setText}
            onPasteFiles={addFiles}
            placeholder={kind === "widget" ? "What should the widget show?" : "Make something…"}
            label={kind === "widget" ? "Start a widget" : "Make something…"}
            files={files.map(({ id, file }) => ({
              name: file.name,
              onRemove: () => setFiles((all) => all.filter((one) => one.id !== id)),
            }))}
            before={
              <button
                type="button"
                aria-label="Add files"
                aria-haspopup="dialog"
                aria-expanded={sheet === "start" || undefined}
                onClick={() => setSheet("start")}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
              >
                <PlusIcon className="size-5" />
              </button>
            }
            onSend={(bot, words) =>
              boardOf(boards, bot)?.make(words, kind, files, () => {
                setText("")
                setFiles([])
              })
            }
          />
        )}
      </InSlot>
      <InSlot slot={slots.over}>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const picked = [...(e.target.files ?? [])]
            e.target.value = ""
            if (picked.length) addFiles(picked)
          }}
        />
        <Presence>
          {sheet === "start" && (
            <CanvasStartSheet
              key="start"
              ideas={STARTERS}
              onFiles={() => {
                setSheet("")
                picker.current?.click()
              }}
              onIdea={(words) => {
                setText(words)
                setSheet("")
              }}
              onClose={() => setSheet("")}
            />
          )}
          {sheet === "gallery" && (
            <PageSheet key="gallery" title="Which bot gets it?" onClose={() => setSheet("")}>
              <BotMenu
                bare
                label="Which bot gets it?"
                bots={faces.bots.filter((b) => galleries.includes(b))}
                recent={faces.bots.filter((b) => galleries.includes(b)).slice(0, 3)}
                offOf={(b) => (b.presence === "offline" ? `${b.name} is offline` : undefined)}
                onPick={(b) => {
                  setSheet("")
                  boardOf(boards, b)?.onGallery?.()
                }}
              />
            </PageSheet>
          )}
        </Presence>
        {boards.map(({ bot, board }) => (
          <Fragment key={bot.id}>{board.over}</Fragment>
        ))}
      </InSlot>
    </>
  )
}
