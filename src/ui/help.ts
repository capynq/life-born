import { SMBH } from '../config'
import { C, PALETTE_HEX } from '../render/palette'
import { element, iconButton } from './dom'

export interface HelpHandlers {
  onShowTips(): void
  onOpen?(): void
  onClose?(): void
}

interface Entry {
  keys: string
  text: string
}

export const START_HERE: readonly Entry[] = [
  { keys: 'Space', text: 'pause or resume · before the Big Bang, starts it' },
  { keys: '[ and ]', text: 'slower and faster' },
  { keys: 'Click', text: 'select a body' },
  { keys: 'N', text: 'jump to the next habitable world' },
  { keys: 'Enter', text: 'dive in: step closer to the selected star' },
  { keys: 'Esc', text: 'back out one layer' },
]

export type ControlGroupId = 'move' | 'select' | 'time' | 'planets' | 'view'

export const CONTROL_GROUPS: readonly { id: ControlGroupId; entries: readonly Entry[] }[] = [
  {
    id: 'move',
    entries: [
      { keys: 'Drag', text: 'pan the view (touch: one finger)' },
      { keys: 'Scroll / pinch', text: 'zoom around the pointer' },
      { keys: 'Backspace', text: 'zoom back out · double-click empty space' },
      { keys: '+ / -  0', text: 'zoom in or out · reset view' },
    ],
  },
  {
    id: 'select',
    entries: [
      { keys: 'Click / tap', text: 'select a body · empty space deselects (ignored while following)' },
      { keys: 'Click a galaxy name', text: 'inspect a galaxy' },
      { keys: 'Gas clouds', text: 'pass through to what is beneath · select them with "Select gas clouds" in settings' },
      { keys: 'Double-click a star', text: 'dive in and follow it (double-tap on touch)' },
      { keys: "Click a star's name", text: 'rename it on its card · Enter saves, Esc cancels, empty restores the generated name' },
      { keys: 'Enter', text: 'Dive in: the selected star, then its planet or moon, one step at a time' },
      { keys: 'F', text: 'follow the selected body' },
      { keys: 'Y', text: "your stars: the stars you named, and how each one's life went · Let go on a star's card gives it back" },
    ],
  },
  {
    id: 'time',
    entries: [
      { keys: 'Space', text: 'pause or resume (also with a button focused)' },
      { keys: '[ and ]', text: 'slower and faster (¼x – 64x)' },
      { keys: 'Speed slider', text: 'drag or use arrow keys · the hollow mark shows the speed this device actually runs' },
      { keys: '\\', text: 'reset speed to 1x' },
    ],
  },
  {
    id: 'planets',
    entries: [
      { keys: 'Click a planet', text: 'inspect it (in a close-up of a star)' },
      { keys: 'In a close-up', text: 'Enter dives in · Backspace steps out · drag or ← → turns the globe · C toggles the clouds' },
      { keys: 'K', text: 'up to the parent planet from a moon close-up (or click the edge marker)' },
      { keys: 'P', text: 'highlight habitable · green rings mark stars with habitable worlds' },
      { keys: '', text: 'tiny dots circle each star with planets; a green dot means a habitable world' },
      { keys: 'N', text: 'next habitable world · dives to it and follows its best planet' },
    ],
  },
  {
    id: 'view',
    entries: [
      { keys: 'Gear', text: 'settings' },
      { keys: 'Settings', text: 'UI scale, reduced motion, Nebulae (the haze strength), Quiet, stats and the link' },
      { keys: 'U', text: 'hide the interface · press again to show it' },
      { keys: 'D', text: 'dark matter view' },
      { keys: 'L', text: 'event log · filter to critical events; click an entry to go there' },
      { keys: 'G', text: 'galaxy finder: established galaxies by star count · click a row or use ↑ ↓ Enter to fly there · the HUD galaxy line opens it too' },
      { keys: 'T', text: 'cosmic calendar: a strip from the Big Bang to now, one tick per first · hover for its name and age, click to fly there' },
      { keys: 'Q', text: 'quiet: hides pop-ups and the hint line, the log keeps recording · the same switch is in settings' },
      { keys: 'I', text: 'stats: show or hide the counters' },
      { keys: 'H or ?', text: 'this help · other keys wait while it is open' },
      { keys: 'Esc', text: 'closes one layer at a time: settings, hidden UI, help, calendar, log, galaxies, close-up, stop following, then deselect' },
      { keys: 'Idle', text: 'after 30 s with no input the view tours galaxies and habitable worlds · any input takes over · Settings turns the tour off' },
    ],
  },
]

export const CONTROLS: readonly Entry[] = CONTROL_GROUPS.flatMap((group) => group.entries)

export const COSMOS_CONTROLS: readonly Entry[] = [
  { keys: 'Space ×N', text: 'how much space has stretched since the Big Bang · the readout in the top panel updates about once a second' },
  { keys: 'Afterglow', text: 'the faint, mottled warmth across the view is the light left over from the first moments · Nebulae Off hides it' },
  { keys: 'Fate', text: 'how the universe ends, picked on the Singularity before the Big Bang · Realistic never ends, Freeze never ends with slowing expansion, Crunch falls back together at 60 minutes, Rip tears everything apart near 65 · the top panel says shrinking or tearing once that starts' },
]

interface LegendEntry {
  swatch: string
  ring?: string
  round?: boolean
  dim?: boolean
  dashed?: boolean
  name: string
  note: string
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function nextFocusIndex(count: number, current: number, backwards: boolean): number {
  if (count === 0) {
    return -1
  }
  if (current < 0 || current >= count) {
    return backwards ? count - 1 : 0
  }
  if (backwards) {
    return current === 0 ? count - 1 : current - 1
  }
  return current === count - 1 ? 0 : current + 1
}

export const LEGEND: readonly LegendEntry[] = [
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.indigo]}, ${PALETTE_HEX[C.teal]}, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.ice]}, ${PALETTE_HEX[C.mist]}, ${PALETTE_HEX[C.white]})`,
    name: 'Gas & dust',
    note: 'the raw material of the cosmos · indigo to white, denser is brighter',
  },
  { swatch: PALETTE_HEX[C.rockyDust], name: 'Rocky dust', note: 'grey grit that still feeds older stars' },
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.starDeepRed]}, ${PALETTE_HEX[C.starYellow]}, ${PALETTE_HEX[C.starBlue]})`,
    name: 'Stars',
    note: 'red = small & cool, blue = massive & hot',
  },
  { swatch: PALETTE_HEX[C.starRed], round: true, name: 'Red giant', note: 'an old star swelling before it dies' },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.white]}, ${PALETTE_HEX[C.starBlue]})`,
    round: true,
    name: 'White dwarf',
    note: 'the small hot core a gentle star leaves behind',
  },
  {
    swatch: PALETTE_HEX[C.cyan],
    ring: PALETTE_HEX[C.teal],
    name: 'Pulsar',
    note: 'a spinning neutron star left by a supernova',
  },
  {
    swatch: PALETTE_HEX[C.void],
    ring: PALETTE_HEX[C.starPale],
    round: true,
    name: 'Black hole',
    note: 'a dark core with a pale gold rim: the event horizon',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.white]}, ${PALETTE_HEX[C.peach]}, ${PALETTE_HEX[C.orchid]})`,
    round: true,
    name: 'Supernova',
    note: 'a massive star explodes — its gas seeds new stars',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.teal]}, ${PALETTE_HEX[C.jungle]})`,
    round: true,
    name: 'Planetary nebula',
    note: 'the glowing shell a small star sheds',
  },
  {
    swatch: `linear-gradient(0deg, ${PALETTE_HEX[C.ice]}, transparent)`,
    name: 'Black-hole jets',
    note: "what a black hole couldn't swallow, blown back out",
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.white]}, ${PALETTE_HEX[C.starBlue]})`,
    round: true,
    name: 'Binary star',
    note: 'two suns, one centre: close pairs share it, wide ones have a companion on its own path',
  },
  { swatch: PALETTE_HEX[C.ice], name: 'Debris stream', note: 'a star torn apart by a black hole, or gas pouring onto a white dwarf' },
  { swatch: PALETTE_HEX[C.cyan], ring: PALETTE_HEX[C.teal], round: true, name: 'Nova shell', note: 'a white dwarf flares as a nova: a thin ring spreads out' },
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.plum]}, ${PALETTE_HEX[C.violet]}, ${PALETTE_HEX[C.orchid]})`,
    name: 'Dark matter',
    note: 'visible in DM view (D) · plum to orchid',
  },
  {
    swatch: `radial-gradient(circle, ${PALETTE_HEX[C.violet]}, transparent)`,
    round: true,
    name: 'Dark halo',
    note: `the unseen mass around a galaxy. Its central black hole stops growing by feeding at ${Math.round(SMBH.share * 100)}% of its stars' mass.`,
  },
  { swatch: PALETTE_HEX[C.orchid], name: 'Nebula', note: 'left behind by star collisions' },
  { swatch: PALETTE_HEX[C.slate], round: true, name: 'Rogue planet', note: 'a world torn loose from its star, drifting cold' },
  {
    swatch: `linear-gradient(90deg, ${PALETTE_HEX[C.lava]}, ${PALETTE_HEX[C.desert]}, ${PALETTE_HEX[C.ocean]}, ${PALETTE_HEX[C.cyan]}, ${PALETTE_HEX[C.snow]}, ${PALETTE_HEX[C.sand]}, ${PALETTE_HEX[C.ice]})`,
    round: true,
    name: 'Planets',
    note: 'colour shows the world type; a faded slot in the strip is a lost world (hover it)',
  },
  {
    swatch: 'transparent',
    ring: PALETTE_HEX[C.slate],
    round: true,
    dim: true,
    name: 'Lost world',
    note: 'a faded slot in the planet strip: torn away or swallowed',
  },
  { swatch: PALETTE_HEX[C.haze], round: true, name: 'Moon', note: 'orbits a planet; click one in the planet card to select it' },
  { swatch: PALETTE_HEX[C.navy], name: 'Orbit', note: 'the path a planet or moon follows around its star' },
  { swatch: PALETTE_HEX[C.taiga], name: 'Habitable zone', note: 'where water can stay liquid' },
  { swatch: PALETTE_HEX[C.indigo], name: 'Frost line', note: 'beyond it, ice and giant planets form' },
  {
    swatch: 'transparent',
    ring: PALETTE_HEX[C.forest],
    round: true,
    name: 'Habitable world',
    note: 'a green ring (P): this star has a planet where water can stay liquid',
  },
  {
    swatch: `radial-gradient(circle at 25% 30%, ${PALETTE_HEX[C.mist]} 1px, transparent 1.5px), radial-gradient(circle at 70% 65%, ${PALETTE_HEX[C.mist]} 1px, transparent 1.5px), radial-gradient(circle at 45% 80%, ${PALETTE_HEX[C.mist]} 1px, transparent 1.5px)`,
    name: 'Belts',
    note: 'asteroids and icy leftovers',
  },
  {
    swatch: PALETTE_HEX[C.mist],
    round: true,
    name: 'Galaxy names',
    note: 'groups of stars bound together; click a name to inspect',
  },
  { swatch: PALETTE_HEX[C.teal], name: 'Galaxy border', note: 'a solid outline around a galaxy; cyan when selected' },
  { swatch: PALETTE_HEX[C.teal], dim: true, name: 'Galaxy reach', note: 'a faint fade past the border, with its stars tinted; shown on hover or select' },
  { swatch: PALETTE_HEX[C.slate], dim: true, dashed: true, name: 'Distant sky', note: 'decorative background, not an object' },
]

export const HELP_GROUPS_KEY = 'lifeborn.helpGroups'

export const HELP_GROUP_TITLES = {
  move: 'MOVING AROUND',
  select: 'SELECTING & FOLLOWING',
  time: 'TIME',
  planets: 'CLOSE-UP & PLANETS',
  view: 'VIEW & INTERFACE',
  cosmos: 'COSMOS',
  legend: 'LEGEND',
} as const

export type HelpGroupId = keyof typeof HELP_GROUP_TITLES

export type HelpGroupState = Record<string, boolean>

export function helpGroupIds(cosmos: boolean): readonly HelpGroupId[] {
  const controls = CONTROL_GROUPS.map((group) => group.id)
  return cosmos ? [...controls, 'cosmos', 'legend'] : [...controls, 'legend']
}

export function defaultHelpGroupState(ids: readonly string[]): HelpGroupState {
  const allOpen = ids.length <= 3
  return Object.fromEntries(ids.map((id, index) => [id, allOpen || index === 0]))
}

export function viewerStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function readHelpGroupState(storage: Storage | null, ids: readonly string[]): HelpGroupState {
  const state = defaultHelpGroupState(ids)
  try {
    const raw = storage?.getItem(HELP_GROUPS_KEY) ?? null
    const saved: unknown = raw === null ? null : JSON.parse(raw)
    if (typeof saved === 'object' && saved !== null) {
      for (const id of ids) {
        const value = (saved as Record<string, unknown>)[id]
        if (typeof value === 'boolean') {
          state[id] = value
        }
      }
    }
  } catch {
    return state
  }
  return state
}

export function writeHelpGroupState(storage: Storage | null, state: HelpGroupState): void {
  try {
    storage?.setItem(HELP_GROUPS_KEY, JSON.stringify(state))
  } catch {
    return
  }
}

export function toggleHelpGroup(state: HelpGroupState, id: string): HelpGroupState {
  return { ...state, [id]: !state[id] }
}

export function helpGroupView(open: boolean): { expanded: 'true' | 'false'; chevron: string; hidden: boolean } {
  return { expanded: open ? 'true' : 'false', chevron: open ? '▾' : '▸', hidden: !open }
}

export class HelpOverlay {
  private readonly parent: HTMLElement
  private readonly root: HTMLDivElement
  private readonly panel: HTMLElement
  private readonly closeButton: HTMLButtonElement
  private readonly storage: Storage | null
  private readonly handlers: HelpHandlers
  private readonly paints = new Map<string, () => void>()
  private groupState: HelpGroupState = {}
  private opener: HTMLElement | null = null
  private open = false

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') {
      return
    }
    event.preventDefault()
    const stops = [...this.panel.querySelectorAll<HTMLElement>(FOCUSABLE)]
    const current = stops.indexOf(document.activeElement as HTMLElement)
    const next = nextFocusIndex(stops.length, current, event.shiftKey)
    stops[next]?.focus()
  }

  constructor(parent: HTMLElement, handlers: HelpHandlers, cosmos = false, storage: Storage | null = viewerStorage()) {
    this.parent = parent
    this.storage = storage
    this.handlers = handlers
    this.root = element('div', 'modal')
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) {
        this.close()
      }
    })

    this.panel = element('div', 'panel help')
    this.panel.setAttribute('role', 'dialog')
    this.panel.setAttribute('aria-modal', 'true')
    this.panel.setAttribute('aria-labelledby', 'help-title')
    const head = element('div', 'card-head')
    const title = element('div', 'title', 'LIFE-BORN · HELP')
    title.id = 'help-title'
    head.append(title)
    this.closeButton = iconButton('close', 'Close help (Esc)')
    this.closeButton.addEventListener('click', () => {
      this.close()
    })
    head.append(this.closeButton)

    const ids = helpGroupIds(cosmos)
    this.groupState = readHelpGroupState(storage, ids)
    const bodies: Record<string, () => HTMLElement> = {
      cosmos: () => this.controlRows(COSMOS_CONTROLS),
      legend: () => this.legendRows(),
    }
    for (const group of CONTROL_GROUPS) {
      bodies[group.id] = () => this.controlRows(group.entries)
    }
    const start = element('section', 'help-start')
    start.append(element('h3', 'help-start-title', 'Start here'), this.controlRows(START_HERE))
    this.panel.append(head, start, ...ids.map((id) => this.section(id, bodies[id]())))

    const footer = element('div', 'card-actions')
    const expand = element('button', 'btn-text', 'Expand all')
    expand.type = 'button'
    expand.addEventListener('click', () => {
      this.expandAll()
    })
    const tips = element('button', 'btn-text', 'Show tips again')
    tips.type = 'button'
    tips.addEventListener('click', () => {
      handlers.onShowTips()
    })
    footer.append(expand, tips)
    this.panel.append(footer)

    this.root.append(this.panel)
  }

  get isOpen(): boolean {
    return this.open
  }

  toggle(): void {
    if (this.open) {
      this.close()
    } else {
      this.show()
    }
  }

  close(): void {
    if (!this.open) {
      return
    }
    this.open = false
    this.root.remove()
    document.removeEventListener('keydown', this.onKey, true)
    const opener = this.opener
    this.opener = null
    if (opener !== null && opener.isConnected) {
      opener.focus({ preventScroll: true })
    }
    this.handlers.onClose?.()
  }

  private show(): void {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    this.open = true
    this.handlers.onOpen?.()
    this.parent.append(this.root)
    document.addEventListener('keydown', this.onKey, true)
    this.closeButton.focus({ preventScroll: true })
  }

  private expandAll(): void {
    this.groupState = Object.fromEntries(Object.keys(this.groupState).map((id) => [id, true]))
    writeHelpGroupState(this.storage, this.groupState)
    for (const paint of this.paints.values()) {
      paint()
    }
  }

  private section(id: HelpGroupId, body: HTMLElement): HTMLElement {
    const wrap = element('section', 'help-section')
    const bodyId = `help-group-${id}`
    const heading = element('h3', 'help-group-heading')
    const head = element('button', 'help-group-head')
    head.type = 'button'
    head.setAttribute('aria-controls', bodyId)
    const chevron = element('span', 'help-chevron')
    chevron.setAttribute('aria-hidden', 'true')
    head.append(chevron, element('span', 'help-group-title', HELP_GROUP_TITLES[id]))
    heading.append(head)
    body.id = bodyId
    body.classList.add('help-group-body')
    const paint = (): void => {
      const view = helpGroupView(this.groupState[id] === true)
      head.setAttribute('aria-expanded', view.expanded)
      chevron.textContent = view.chevron
      body.hidden = view.hidden
    }
    this.paints.set(id, paint)
    const flip = (): void => {
      this.groupState = toggleHelpGroup(this.groupState, id)
      writeHelpGroupState(this.storage, this.groupState)
      paint()
    }
    head.addEventListener('click', flip)
    head.addEventListener('keydown', (event) => {
      if (event.key === ' ' && !event.repeat) {
        event.preventDefault()
        flip()
      }
    })
    paint()
    wrap.append(heading, body)
    return wrap
  }

  private controlRows(entries: readonly Entry[]): HTMLElement {
    const list = element('dl', 'help-keys')
    for (const entry of entries) {
      list.append(element('dt', '', entry.keys), element('dd', '', entry.text))
    }
    return list
  }

  private legendRows(): HTMLElement {
    const list = element('div', 'help-legend')
    for (const entry of LEGEND) {
      const row = element('div', 'legend-row')
      const swatch = element('span', 'swatch')
      swatch.style.background = entry.swatch
      if (entry.round || entry.ring) {
        swatch.classList.add('round')
      }
      if (entry.ring) {
        swatch.style.borderColor = entry.ring
      }
      if (entry.dim) {
        swatch.style.opacity = '0.4'
      }
      if (entry.dashed) {
        swatch.classList.add('dashed')
      }
      const text = element('span', 'legend-text')
      text.append(element('span', 'legend-name', entry.name), element('span', 'legend-note', entry.note))
      row.append(swatch, text)
      list.append(row)
    }
    return list
  }
}
