import { shownLookOf, type LookLatch, type MorphCause, type WorldLook } from '../surface/morph'
import { tonePaths } from './cardGlyphs'
import { element, setText } from './dom'

/* The small picture of why a world is changing (LB-125): a comet for an impact, a bright star for a brightening one, a swollen star for a giant, a small cold star for a dead one, a sprout for life. 8 x 8, in the icon tones: it stands on a line of small text. */
export const MORPH_GLYPHS: Record<MorphCause, readonly string[]> = {
  impact: ['py......', 'oyy.....', '.royy...', '..royyo.', '...rywzz', '....ozzx', '.y..rzxx', '......x.'],
  star: ['...y....', '.y.p..y.', '..pyyo..', 'ypywyyoy', '..yyyo..', '..yyoo..', '.y..o.y.', '....y...'],
  giant: ['..oorr..', '.oyyorr.', 'oyppyorr', 'oypyyorR', 'ooyyorrR', 'roorrrRR', '.rrrrRR.', '..rRRR..'],
  death: ['........', '...i....', '..wwi...', '.wwiiB..', '.iwiBb..', '..iBb...', '...b....', '........'],
  life: ['.ll..lg.', 'llg.lggf', '.lggggf.', '...gf...', '...gf...', '..DDOO..', '.DDOOCC.', 'DOOCCCCC'],
}

const HOT = new Set(['desert', 'greenhouse', 'lava', 'barren'])
const COLD = new Set(['frozen', 'icy-ocean'])

function starLine(from: WorldLook, to: WorldLook, opener: string): string {
  if (to.cls === 'greenhouse') {
    return `${opener}: clouds are closing in`
  }
  if (to.cls === 'lava') {
    return `${opener}: the rock is melting`
  }
  if (COLD.has(to.cls)) {
    return `${opener}: the seas are freezing`
  }
  if (from.cls === 'lava') {
    return `${opener}: the rock is cooling`
  }
  if (from.cls === 'greenhouse') {
    return `${opener}: the clouds are parting`
  }
  if (COLD.has(from.cls)) {
    return `${opener}: the ice is melting`
  }
  if (from.wet && HOT.has(to.cls)) {
    return `${opener}: seas are drying`
  }
  return `${opener}: the world is changing`
}

/* One short line for a running change, from the look it leaves and the look it heads for. */
export function morphLine(cause: MorphCause, from: WorldLook, to: WorldLook): string {
  if (cause === 'impact') {
    if (to.bare && !from.bare) {
      return 'Air torn away by an impact'
    }
    if (from.wet && !to.wet) {
      return 'Oceans boiling away after an impact'
    }
    if (!from.wet && to.wet) {
      return 'An impact brought water'
    }
    return 'Reshaped by an impact'
  }
  if (cause === 'life') {
    return (to.life ?? 0) < (from.life ?? 0) ? 'Life is dying back' : 'Life is spreading'
  }
  if (cause === 'death') {
    return COLD.has(to.cls) ? 'The star has died: the world is freezing' : from.cls === 'lava' ? 'The star has died: the rock is cooling' : 'The star has died: the world is changing'
  }
  if (cause === 'giant') {
    return starLine(from, to, 'The star is swelling into a giant')
  }
  const brighter = from.cls !== 'lava' && (HOT.has(to.cls) || COLD.has(from.cls))
  return starLine(from, to, brighter ? 'The star is brightening' : 'The star is dimming')
}

/* The card's change note: on a planet card its line is kept under the portrait (LB-127), empty while the look is settled, so a change that starts or ends moves nothing on the card; a close-up card, with no portrait, drops the empty line; hidden on any other card. */
export class MorphNote {
  readonly node: HTMLDivElement
  private readonly icon: SVGSVGElement
  private readonly text: HTMLSpanElement
  private allowed = false
  private latch: LookLatch | null = null
  private key = ''

  constructor() {
    this.node = element('div', 'card-morph')
    this.node.hidden = true
    this.node.innerHTML = '<svg class="art" style="--art-w:8;--art-h:8" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true" focusable="false"></svg>'
    this.icon = this.node.querySelector('svg') as SVGSVGElement
    this.text = element('span', 'card-morph-text')
    this.node.append(this.text)
  }

  allow(on: boolean): void {
    this.allowed = on
    this.render()
  }

  show(latch: LookLatch | null): void {
    this.latch = latch
    this.render()
  }

  private render(): void {
    const latch = this.latch
    this.node.hidden = !this.allowed
    this.node.classList.toggle('is-idle', latch === null)
    if (!this.allowed || latch === null) {
      return
    }
    const from = latch.base === null ? latch.from : shownLookOf({ ...latch, p: 0 })
    const to = latch.aim === 1 ? latch.to : latch.from
    const line = morphLine(latch.cause, latch.aim === 1 ? from : latch.to, to)
    const key = `${latch.cause}|${line}`
    if (key !== this.key) {
      this.key = key
      this.icon.innerHTML = tonePaths(MORPH_GLYPHS[latch.cause])
      setText(this.text, line)
    }
  }
}
