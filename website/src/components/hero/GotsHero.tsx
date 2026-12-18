import { createContext, useContext, useEffect, useId, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowUp,
  AudioLines,
  Check as Tick,
  ChevronsUpDown,
  Code,
  FolderOpen,
  Frame,
  History,
  Layers,
  Menu,
  MessageCircle,
  Mic,
  MoreVertical,
  Plus,
  Search,
  SendHorizontal,
  Smile,
  Telescope,
  Users,
  Video,
  X,
} from 'lucide-react'
import { Bar, Collapse, Keyboard, Phone, Stage, States, Stream, Window, type Act } from '../../stageshow/kit'
import { coinSvg, type CoinState, type FaceName } from '../../lib/coin'
import './gots.css'
import './gots-next.css'

// The hero film, redrawn on the new app. The story is today's: the Bubble
// dictates a text, Nova gets the trip from a new thread on the phone, its one
// question is answered on the lock screen, and at home the laptop's sidebar
// already holds the thread. What changed is what the Gots screens look like:
// the floating header with the bot's coin, the places row, the sidebar with
// Today's groups, the quiet answered line and coins in place of mascots.
//
// Ahead of the app, as on today's site: answering from the notification, and
// photos in a drawn interface. The Bubble and the messages app are as today.

const TEXT = "Leaving now. Let's plan Lisbon when I'm home."
const ASK = 'Plan a long weekend in Lisbon for us.'
const TITLE = 'Lisbon long weekend'
const QUESTION = 'When would you like to go?'
const PICK = 'Apr 15–19'
const INTRO = 'Pale limestone, yellow trams and river light, from Thursday to Sunday.'
const INTRO_WORDS = INTRO.split(' ').length

type App = 'messages' | 'gots' | 'lock'
type Phase = 'idle' | 'thinking' | 'asked' | 'writing' | 'done'

type S = {
  app: App
  time: string
  bubble: 'idle' | 'rec' | 'wait'
  text: string
  texted: boolean
  keys: boolean
  focus: boolean
  draft: string
  asked: boolean
  phase: Phase
  push: 'none' | 'shown' | 'answered'
  home: boolean
  unread: boolean
  open: boolean
  words: number
  parts: number
  away: boolean
  tap: { x: number; y: number; n: number }
  swipe: number
}

const REST = { wide: { x: 300, y: 470 }, compact: { x: 300, y: 600 } }

const initial: S = {
  app: 'messages',
  time: '6:24',
  bubble: 'idle',
  text: '',
  texted: false,
  keys: true,
  focus: true,
  draft: '',
  asked: false,
  phase: 'idle',
  push: 'none',
  home: false,
  unread: false,
  open: false,
  words: 0,
  parts: 0,
  away: false,
  tap: { x: -99, y: -99, n: 0 },
  swipe: 0,
}

const poster: S = {
  ...initial,
  app: 'lock',
  texted: true,
  keys: false,
  focus: false,
  asked: true,
  phase: 'done',
  home: true,
  open: true,
  words: INTRO_WORDS,
  parts: 3,
}

// ---------- Coins ----------

// The bots' coins, drawn by the page's own coin (lib/coin.ts), so the film's
// faces are the ones the rest of the page shows. The phone and the laptop each
// draw theirs in their own light or dark.
const Dark = createContext(false)

function Coin({ face = 'Sky', state = 'ready', size = 48, still }: { face?: FaceName; state?: CoinState; size?: number; still?: boolean }) {
  const dark = useContext(Dark)
  const html = useMemo(() => coinSvg(face, state, { size, still, mode: dark ? 'dark' : 'light' }), [face, state, size, still, dark])
  return <span className="gn-coin" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />
}

// Gots's mark, the Face (app-next/public/mark.svg)
function FaceMark({ size = 22 }: { size?: number }) {
  const id = `face-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      <defs>
        <linearGradient id={id} x1="9" y1="9" x2="39" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00873F" />
          <stop offset="0.55" stopColor="#1D6FD1" />
          <stop offset="1" stopColor="#C93DA8" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d={FACE_BODY} />
      <path fill="#fff" d={FACE_EYES} />
    </svg>
  )
}

// The app's loader: a ring with an arc turning inside a still frame
function Loader({ size = 16 }: { size?: number }) {
  return (
    <svg className="gh-loader" viewBox="0 0 16 16" width={size} height={size} aria-hidden>
      <circle cx="8" cy="8" r="6.25" fill="none" strokeWidth="1.6" className="gh-loader__track" />
      <g>
        <path d="M8 1.75a6.25 6.25 0 0 1 6.25 6.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  )
}

const FACE_BODY =
  'M24 6.56 L24.93 6.19 L25.89 5.97 L26.86 5.96 L27.79 6.16 L28.67 6.57 L29.47 7.15 L30.19 7.86 L30.84 8.63 L31.44 9.4 L32.01 10.12 L32.6 10.75 L33.24 11.28 L33.96 11.7 L34.76 12.05 L35.64 12.36 L36.57 12.68 L37.5 13.07 L38.39 13.55 L39.17 14.15 L39.81 14.87 L40.26 15.71 L40.52 16.65 L40.59 17.63 L40.5 18.64 L40.31 19.63 L40.08 20.58 L39.87 21.49 L39.73 22.35 L39.7 23.18 L39.8 24 L40.02 24.84 L40.31 25.71 L40.64 26.64 L40.93 27.6 L41.13 28.59 L41.17 29.58 L41.03 30.54 L40.68 31.43 L40.14 32.22 L39.43 32.91 L38.6 33.48 L37.72 33.97 L36.82 34.38 L35.97 34.78 L35.2 35.2 L34.52 35.69 L33.93 36.26 L33.4 36.94 L32.9 37.71 L32.39 38.53 L31.83 39.36 L31.19 40.15 L30.46 40.82 L29.63 41.33 L28.73 41.65 L27.77 41.75 L26.8 41.65 L25.83 41.38 L24.89 41 L24 40.56 L23.15 40.14 L22.34 39.79 L21.54 39.54 L20.72 39.42 L19.87 39.41 L18.97 39.49 L18.01 39.6 L17.01 39.69 L16 39.7 L15.01 39.57 L14.08 39.27 L13.26 38.78 L12.56 38.12 L12.01 37.31 L11.6 36.4 L11.3 35.43 L11.08 34.46 L10.88 33.53 L10.66 32.66 L10.37 31.87 L9.97 31.15 L9.46 30.47 L8.84 29.82 L8.17 29.15 L7.47 28.43 L6.82 27.65 L6.29 26.81 L5.92 25.9 L5.75 24.96 L5.8 24 L6.06 23.06 L6.5 22.16 L7.06 21.32 L7.67 20.53 L8.29 19.79 L8.84 19.07 L9.29 18.35 L9.62 17.6 L9.85 16.79 L9.99 15.91 L10.09 14.97 L10.21 13.98 L10.4 12.99 L10.71 12.03 L11.16 11.16 L11.77 10.42 L12.53 9.84 L13.42 9.43 L14.38 9.19 L15.39 9.09 L16.39 9.07 L17.36 9.09 L18.27 9.08 L19.13 9 L19.93 8.81 L20.7 8.49 L21.48 8.07 L22.27 7.57 L23.11 7.04 Z'
const FACE_EYES =
  'M17 20.6 A1.8 1.8 0 0 1 20.6 20.6 L20.6 24.2 A1.8 1.8 0 0 1 17 24.2 Z M27.4 20.6 A1.8 1.8 0 0 1 31 20.6 L31 24.2 A1.8 1.8 0 0 1 27.4 24.2 Z'

// ---------- The script: today's, beat for beat ----------

async function tap(a: Act<S>, name: string) {
  const r = a.rect(name)
  a.put((s) => ({ tap: { x: r.x + r.width / 2, y: r.y + r.height / 2, n: s.tap.n + 1 } }))
  await a.wait(240)
}

async function script(a: Act<S>) {
  await a.wait(700)
  a.mark('dictate')
  await tap(a, 'bubble')
  a.put({ bubble: 'rec' })
  await a.wait(2000)
  await tap(a, 'bubble-done')
  a.put({ bubble: 'wait' })
  await a.wait(650)
  a.put({ bubble: 'idle', text: TEXT })
  await a.wait(700)
  await tap(a, 'text-send')
  a.mark('texted')
  a.put({ texted: true, text: '' })
  await a.wait(900)
  a.put((s) => ({ swipe: s.swipe + 1 }))
  await a.wait(320)
  a.put({ app: 'gots' })
  await a.wait(900)
  a.mark('ask')
  await tap(a, 'composer')
  await a.wait(250)
  await a.type('draft', ASK, { interval: 42 })
  await a.wait(250)
  await tap(a, 'send')
  a.put({ asked: true, draft: '', keys: false, focus: false, phase: 'thinking' })
  await a.wait(1700)
  a.mark('lock')
  a.put({ app: 'lock' })
  await a.wait(1100)
  a.put({ phase: 'asked', push: 'shown' })
  await a.wait(1700)
  await tap(a, 'push-pick')
  a.mark('answer')
  a.put({ push: 'answered', phase: 'writing' })
  await a.wait(900)
  a.put({ push: 'none' })
  await a.wait(700)
  a.mark('home')
  a.put({ home: true })
  await a.wait(700)
  a.put({ phase: 'done', unread: true })
  await a.wait(500)
  await a.move('row')
  await a.click('row')
  a.mark('open')
  a.put({ open: true, unread: false })
  await a.wait(450)
  for (let i = 1; i <= INTRO_WORDS; i++) {
    a.put({ words: i })
    await a.wait(34)
  }
  for (let i = 1; i <= 3; i++) {
    await a.wait(320)
    a.put({ parts: i })
  }
  void a.move(a.layout === 'compact' ? REST.compact : REST.wide, { duration: 900 })
  await a.wait(3200)
  a.mark('reset')
  await a.snap({ texted: false, text: '', bubble: 'idle', draft: '' })
  a.put({ home: false, away: true, app: 'messages', keys: true, focus: true })
  await a.wait(750)
  await a.snap({ ...initial, away: true })
  a.put({ away: false })
  await a.wait(1000)
}

// What Nova's coin shows, from where the thread is
function novaState(s: S, opened = false): CoinState {
  if (s.phase === 'thinking') return 'thinking'
  if (s.phase === 'writing') return 'writing'
  if (s.phase === 'asked') return 'needs'
  if (s.phase === 'done' && !opened) return 'done'
  return 'ready'
}

// ---------- The phone: today's Bubble and messages app ----------

function Bubble({ face }: { face: S['bubble'] }) {
  return (
    <div className="gh-bubble" data-face={face} data-target="bubble">
      <span className="gh-bubble__mark" aria-hidden>
        {[8, 14, 20, 14, 8].map((h, i) => (
          <i key={i} style={{ height: h }} />
        ))}
      </span>
      <span className="gh-bubble__pill" aria-hidden>
        <X size={20} strokeWidth={2.25} />
        <span className="gh-bubble__level">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${(i * 97) % 600}ms` }} />
          ))}
        </span>
        <span className="gh-bubble__done" data-target="bubble-done">
          <Tick size={20} strokeWidth={2.5} />
        </span>
      </span>
      <span className="gh-bubble__wait" aria-hidden>
        <Loader size={22} />
      </span>
    </div>
  )
}

function Messages({ s }: { s: S }) {
  return (
    <div className="gh-sms">
      <div className="gh-sms__bar">
        <ArrowLeft size={24} />
        <span className="gh-sms__face">S</span>
        <span className="gh-sms__name">Sam</span>
        <Video size={24} />
        <MoreVertical size={24} />
      </div>
      <div className="gh-sms__thread">
        <div className="gh-sms__msg" data-from="them">
          <Bar w={150} h={9} tone={2} />
          <Bar w={96} h={9} tone={2} />
        </div>
        <Collapse open={s.texted} reveal="drop" from="below">
          <div className="gh-sms__msg" data-from="me">
            {TEXT}
          </div>
        </Collapse>
      </div>
      <div className="gh-sms__compose">
        <span className="gh-sms__round">
          <Plus size={22} />
        </span>
        <div className="gh-sms__field" data-filled={s.text !== '' || undefined}>
          <Smile size={22} />
          <span className="gh-sms__text">{s.text || <span className="gh-sms__hint">Text message</span>}</span>
        </div>
        <span className="gh-sms__send" data-target="text-send" data-ready={s.text !== '' || undefined}>
          <SendHorizontal size={20} />
        </span>
      </div>
      <Bubble face={s.bubble} />
    </div>
  )
}

// ---------- Gots, new app ----------

// The header with no bar: menu, the bot's face, search, floating over a fade
function FloatHeader({ state }: { state: CoinState }) {
  return (
    <div className="gn-head">
      <span className="gn-float">
        <Menu size={20} />
      </span>
      <span className="gn-face">
        <Coin face="Sky" state={state} size={48} />
      </span>
      <span className="gn-float">
        <Search size={20} />
      </span>
    </div>
  )
}

const PLACES = [
  { id: 'chat', name: 'Chat', icon: MessageCircle },
  { id: 'threads', name: 'Threads', icon: Layers },
  { id: 'canvas', name: 'Canvas', icon: Frame },
  { id: 'research', name: 'Research', icon: Telescope },
  { id: 'meetings', name: 'Meetings', icon: AudioLines },
] as const

// The five places in a row under the composer, on a phone
function PlacesRow({ on }: { on: string }) {
  return (
    <div className="gn-places">
      {PLACES.map(({ id, name, icon: Icon }) => (
        <span key={id} className="gn-places__item" data-on={id === on || undefined}>
          <Icon size={20} />
          {name}
        </span>
      ))}
    </div>
  )
}

function Composer({ s, hint }: { s: S; hint: string }) {
  return (
    <div className="gn-composer" data-target="composer" data-focus={s.focus || undefined}>
      <span className="gn-composer__plus">
        <Plus size={20} />
      </span>
      <span className="gn-composer__text">
        {s.draft ? (
          <span data-typing data-snap>
            {s.draft}
            <span className="gh-caret" data-typing />
          </span>
        ) : (
          <span className="gn-composer__hint">{hint}</span>
        )}
      </span>
      <span className="gn-composer__mic" data-off={s.draft !== '' || undefined}>
        <Mic size={20} />
      </span>
      <span className="gn-composer__send" data-target="send" data-ready={s.draft !== '' || undefined}>
        <ArrowUp size={20} strokeWidth={2.5} />
      </span>
    </div>
  )
}

// A filler row: a thread's anatomy with bars for words
function FillRow({ w, icon: Icon = MessageCircle }: { w: number; icon?: typeof MessageCircle }) {
  return (
    <div className="gn-row" data-filler>
      <span className="gn-row__tile">
        <Icon size={14} />
      </span>
      <span className="gn-row__text">
        <Bar w={w} h={8} tone={2} />
        <Bar w={w + 36} h={7} tone={1} />
      </span>
    </div>
  )
}

// Gots on the phone: Nova's Threads, where a new thread starts from the box at
// the foot; sending opens it, with Nova thinking under the message
function GotsPhone({ s }: { s: S }) {
  return (
    <div className="gn-app">
      <FloatHeader state={novaState(s)} />
      <div className="gn-today" data-on={!s.asked || undefined}>
        <div className="gn-switch">
          <span data-on>Today</span>
          <span>All threads</span>
        </div>
        <div className="gn-today__date">Saturday, Nov 15</div>
        <div className="gn-today__line">2 done today</div>
        <div className="gn-group">Done today</div>
        <FillRow w={150} />
        <FillRow w={118} icon={Code} />
      </div>
      <div className="gn-thread" data-on={s.asked || undefined}>
        <div className="gn-mine">{ASK}</div>
        <Collapse open={s.asked}>
          <p className="gn-status">
            <Coin face="Sky" state="thinking" size={24} /> Thinking
          </p>
        </Collapse>
      </div>
      <div className="gh-app__foot gn-foot" data-keys={s.keys || undefined}>
        <Composer s={s} hint={s.asked ? 'Message Nova' : 'New thread'} />
        <PlacesRow on="threads" />
      </div>
    </div>
  )
}

// Android's lock screen. The notification's two buttons answer Nova where it
// asks; that is ahead of the app, as it is on today's site.
function Lock({ s }: { s: S }) {
  return (
    <div className="gh-lock">
      <div className="gh-lock__clock">{s.time.replace(':', '\n')}</div>
      <div className="gh-lock__date">Sat, Nov 15</div>
      <div className="gh-note" data-on={s.push !== 'none' || undefined} data-answered={s.push === 'answered' || undefined}>
        <div className="gh-note__head">
          <span className="gn-note__mark">
            <FaceMark size={22} />
          </span>
          <span>Gots</span>
          <span className="gh-note__when">· now</span>
        </div>
        <div className="gh-note__title">{TITLE}</div>
        <div className="gh-note__body">{QUESTION}</div>
        <div className="gh-note__actions">
          <span>Feb 18–22</span>
          <span data-target="push-pick">{PICK}</span>
        </div>
        <div className="gh-note__sent">
          <Tick size={16} strokeWidth={2.5} /> Answered
        </div>
      </div>
    </div>
  )
}

// ---------- The laptop ----------

const TILES = [
  { name: 'Projects', icon: FolderOpen },
  { name: 'Code', icon: Code },
  { name: 'Routines', icon: History },
  { name: 'Rooms', icon: Users },
]

// The thread the phone started, moving through Today's groups: it needs you,
// then it's working, then it's done and unread
function LiveRow({ s }: { s: S }) {
  const waiting = s.phase === 'asked'
  const working = s.phase === 'thinking' || s.phase === 'writing'
  return (
    <div
      className="gn-row gn-row--live"
      data-target="row"
      data-cursor="pointer"
      data-selected={s.open || undefined}
      data-tone={waiting ? 'info' : working ? 'hub' : undefined}
    >
      <span className="gn-row__tile">
        <MessageCircle size={14} />
      </span>
      <span className="gn-row__text">
        <span className="gn-row__title" data-unread={s.unread || undefined}>
          {TITLE}
        </span>
        <span className="gn-row__line">
          <States
            align="start"
            value={waiting ? 'waiting' : s.phase === 'done' ? 'done' : 'working'}
            states={{ working: 'Writing', waiting: '1 question to answer', done: 'Here’s your long weekend.' }}
          />
        </span>
      </span>
      <span className="gn-row__end">
        <span className="gn-row__spin" data-on={working || undefined}>
          <Loader size={16} />
        </span>
        <span className="gn-row__dot" data-on={s.unread || undefined} />
      </span>
    </div>
  )
}

// The sidebar, docked open on a desktop: the bot card, search, the five
// places, Today's threads and the four tiles at the foot
function Sidebar({ s, compact }: { s: S; compact?: boolean }) {
  const waiting = s.phase === 'asked'
  const working = s.phase === 'thinking' || s.phase === 'writing'
  const group = waiting ? 'Needs you' : working ? 'Working now' : 'Done today'
  return (
    <div className={compact ? 'gn-side gh-list' : 'gn-side'}>
      <div className="gn-card">
        <Coin face="Sky" state={waiting ? 'needs' : working ? 'working' : 'ready'} size={40} />
        <span className="gn-card__text">
          <span className="gn-card__name">Nova</span>
          <span className="gn-card__line">Home · online</span>
        </span>
        <ChevronsUpDown size={16} />
      </div>
      <div className="gn-find">
        <Search size={15} />
        <span>Search or go anywhere</span>
        <kbd>Ctrl K</kbd>
      </div>
      <div className="gn-placelist">
        {PLACES.map(({ id, name, icon: Icon }) => (
          <span key={id} className="gn-place" data-on={(id === 'chat' && !s.open) || undefined}>
            <Icon size={17} />
            <span className="gn-place__name">{name}</span>
            {id === 'threads' && s.asked && (
              <span className="gn-place__line" data-tone={waiting ? 'info' : undefined}>
                <States
                  align="end"
                  value={waiting ? 'waiting' : working ? 'working' : 'none'}
                  states={{ waiting: '1 needs you', working: '1 working', none: '' }}
                />
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="gn-groups">
        <Collapse open={s.asked} reveal="drop">
          <div className="gn-group" data-info={waiting || undefined}>
            <States align="start" value={group} states={{ 'Needs you': 'Needs you', 'Working now': 'Working now', 'Done today': 'Done today' }} />
          </div>
          <LiveRow s={s} />
          {s.phase !== 'done' && <div className="gn-group">Done today</div>}
        </Collapse>
        {!s.asked && <div className="gn-group">Done today</div>}
        <FillRow w={104} />
        <FillRow w={82} icon={Code} />
        <FillRow w={120} />
      </div>
      <div className="gn-tiles">
        {TILES.map(({ name, icon: Icon }) => (
          <span key={name} className="gn-tile">
            <Icon size={18} />
            {name}
          </span>
        ))}
      </div>
    </div>
  )
}

const SPOTS = [
  { name: 'Alfama', where: 'Old Town', look: 'alfama' },
  { name: 'Senhora do Monte', where: 'Graça', look: 'monte' },
  { name: 'Jerónimos', where: 'Belém', look: 'belem' },
]

const TASTES = [
  ['Pastel de nata', '€1.50'],
  ['Bacalhau à Brás', '€16'],
  ['Polvo à lagareiro', '€22'],
]

// The main pane: Nova's Chat until the thread is clicked, then the thread,
// with the phone's message, the quiet line of what was answered, and the
// interface Nova drew
function Main({ s }: { s: S }) {
  return (
    <div className="gn-main">
      <FloatHeader state={novaState(s, s.open)} />
      <div className="gn-pane gn-pane--chat">
        <div className="gn-col">
          <div className="gn-mine gn-mine--bar">
            <Bar w={150} h={9} tone={2} />
          </div>
          <div className="gn-said">
            <Bar w={340} h={9} tone={2} />
            <Bar w={300} h={9} tone={2} />
            <Bar w={210} h={9} tone={2} />
          </div>
          <div className="gn-mine gn-mine--bar">
            <Bar w={110} h={9} tone={2} />
          </div>
          <div className="gn-said">
            <Bar w={320} h={9} tone={2} />
            <Bar w={250} h={9} tone={2} />
          </div>
        </div>
        <div className="gn-dock">
          <span className="gn-composer gn-composer--still">
            <span className="gn-composer__plus">
              <Plus size={18} />
            </span>
            <span className="gn-composer__text">
              <span className="gn-composer__hint">Message Nova</span>
            </span>
            <span className="gn-composer__mic">
              <Mic size={18} />
            </span>
          </span>
        </div>
      </div>
      <div className="gn-pane gn-pane--thread">
        <div className="gn-col">
          <div className="gn-mine">{ASK}</div>
          <p className="gn-answer">
            <Tick size={14} strokeWidth={2.5} /> {PICK}
          </p>
          <div className="gn-ui">
            <div className="gn-ui__title">A long weekend in Lisbon</div>
            <Stream className="gn-ui__intro" text={INTRO} count={s.words} />
            <div className="gn-ui__spots">
              {SPOTS.map((p, i) => (
                <div key={p.name} className="gn-spot" data-on={s.parts > i || undefined}>
                  <span className="gh-photo" data-look={p.look} />
                  <span className="gn-spot__name">{p.name}</span>
                  <span className="gn-spot__where">{p.where}</span>
                </div>
              ))}
            </div>
            <div className="gn-ui__table" data-on={s.parts > 2 || undefined}>
              <div className="gn-ui__caption">Three things to taste</div>
              {TASTES.map(([dish, price]) => (
                <div key={dish} className="gn-ui__tr">
                  <span>{dish}</span>
                  <span>{price}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// The film follows the page's light or dark, as the rest of the page does
function usePageTheme() {
  const read = () => matchMedia('(prefers-color-scheme: dark)').matches
  const [dark, setDark] = useState(read)
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)')
    const update = () => setDark(read())
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return dark
}

export default function GotsHero() {
  const dark = usePageTheme()
  return (
    <Dark.Provider value={dark}>
      <Stage
        theme={dark ? 'dark' : 'light'}
        width={1040}
        height={560}
        compact={{ below: 640, width: 358, height: 640 }}
        initial={initial}
        poster={poster}
        script={script}
        play="loop"
        cursor={{ at: REST, idle: 1500 }}
        className="gh gn"
      >
        {(s, _rect, layout) => {
          const narrow = layout === 'compact'
          return (
            <div className="gh-scene" data-away={s.away || undefined} data-home={s.home || undefined} data-open={s.open || undefined}>
              <Window className="gh-win" receded={!s.home} sidebarWidth={268} sidebar={narrow ? undefined : <Sidebar s={s} />}>
                {narrow ? (
                  <div className="gh-pane">
                    <Sidebar s={s} compact />
                    <div className="gh-side">
                      <Main s={s} />
                    </div>
                  </div>
                ) : (
                  <Main s={s} />
                )}
              </Window>

              <div className="gh-hand">
                <Phone
                  width={narrow ? 310 : 350}
                  frame="android"
                  time={s.time}
                  dark={s.app === 'lock'}
                  wallpaper={s.app === 'lock' ? 'linear-gradient(180deg, #1d2a3a 0%, #2c3b52 55%, #4a4a63 100%)' : undefined}
                  className="gh-phone"
                >
                  <Dark.Provider value={false}>
                  <div className="gh-screens" data-app={s.app}>
                    <div className="gh-screen" data-name="messages">
                      <Messages s={s} />
                    </div>
                    <div className="gh-screen" data-name="gots">
                      <GotsPhone s={s} />
                    </div>
                    <div className="gh-screen" data-name="lock">
                      <Lock s={s} />
                    </div>
                    <div className="gh-keys" data-on={s.keys || undefined}>
                      <Keyboard typed={s.app === 'gots' ? s.draft : ''} suggestions={['the', 'I', 'and']} />
                    </div>
                    <span key={s.swipe} className="gh-swipe" data-go={s.swipe > 0 || undefined} />
                  </div>
                  </Dark.Provider>
                </Phone>
              </div>

              <span key={s.tap.n} className="gh-tap" style={{ left: s.tap.x, top: s.tap.y }} data-go={s.tap.n > 0 || undefined} />
            </div>
          )
        }}
      </Stage>
    </Dark.Provider>
  )
}
