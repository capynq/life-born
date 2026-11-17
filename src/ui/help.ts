import { C, PALETTE_HEX } from '../render/palette'
import { element, iconButton } from './dom'

export interface HelpHandlers {
  onShowTips(): void
}

interface Entry {
  keys: string
  text: string
}

export const CONTROLS: readonly Entry[] = [
  { keys: 'Drag', text: 'pan the view (touch: one finger)' },
  { keys: 'Scroll / pinch', text: 'zoom around the pointer' },
  { keys: 'Click / tap', text: 'select a body · empty space deselects (ignored while following)' },
  { keys: 'Click a galaxy name', text: 'inspect a galaxy' },
  { keys: 'Double-click / double-tap a star', text: 'dive in and follow it' },
  { keys: 'Click a planet', text: 'inspect it (in a close-up of a star)' },
  { keys: 'Enter', text: 'dive into the selected star' },
  { keys: 'Backspace', text: 'zoom back out · double-click empty space' },
  { keys: 'Space', text: 'pause or resume (also with a button focused)' },
  { keys: '[ and ]', text: 'slower and faster (¼x – 20x)' },
  { keys: 'D', text: 'dark matter view' },
  { keys: 'P', text: 'planets overlay · green rings mark stars with habitable worlds' },
  { keys: 'N', text: 'next habitable world · dives to it and follows its best planet' },
  { keys: 'L', text: 'event log · filter to critical events; click an entry to go there' },
  { keys: 'F', text: 'follow the selected body' },
  { keys: 'I', text: 'stats: show or hide the counters' },
  { keys: '+ / -  0', text: 'zoom in or out · reset view' },
  { keys: 'H or ?', text: 'this help · other keys wait while it is open' },
  { keys: 'Esc', text: 'close the top layer: help, then the log, then stop following, then deselect' },
]

interface LegendEntry {
  swatch: string
  ring?: string
  round?: boolean
  dim?: boolean
  name: string
  note: string
}

export const LEGEND: readonly LegendEntry[] = [
  { swatch: PALETTE_HEX[C.cyan], name: 'Gas & dust', note: 'the raw material of the cosmos' },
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
    ring: PALETTE_HEX[C.orchid],
    round: true,
    name: 'Black hole',
    note: 'a dark core with a magenta rim: the event horizon',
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
  { swatch: PALETTE_HEX[C.violet], name: 'Dark matter', note: 'visible in DM view (D)' },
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
  { swatch: PALETTE_HEX[C.slate], dim: true, name: 'Distant sky', note: 'decorative background, not an object' },
]

export class HelpOverlay {
  private readonly parent: HTMLElement
  private readonly root: HTMLDivElement
  private open = false

  constructor(parent: HTMLElement, handlers: HelpHandlers) {
    this.parent = parent
    this.root = element('div', 'modal')
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) {
        this.close()
      }
    })

    const panel = element('div', 'panel help')
    const head = element('div', 'card-head')
    head.append(element('div', 'title', 'LIFE-BORN · HELP'))
    const close = iconButton('close', 'Close help (Esc)')
    close.addEventListener('click', () => {
      this.close()
    })
    head.append(close)

    panel.append(head, this.section('CONTROLS', this.controlRows()), this.section('LEGEND', this.legendRows()))

    const footer = element('div', 'card-actions')
    const tips = element('button', 'btn-text', 'Show tips again')
    tips.type = 'button'
    tips.addEventListener('click', () => {
      handlers.onShowTips()
    })
    footer.append(tips)
    panel.append(footer)

    this.root.append(panel)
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
    this.open = false
    this.root.remove()
  }

  private show(): void {
    this.open = true
    this.parent.append(this.root)
  }

  private section(title: string, body: HTMLElement): HTMLElement {
    const wrap = element('div', 'help-section')
    wrap.append(element('div', 'title', title), body)
    return wrap
  }

  private controlRows(): HTMLElement {
    const list = element('dl', 'help-keys')
    for (const entry of CONTROLS) {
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
      const text = element('span', 'legend-text')
      text.append(element('span', 'legend-name', entry.name), element('span', 'legend-note', entry.note))
      row.append(swatch, text)
      list.append(row)
    }
    return list
  }
}
