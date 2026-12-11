import { C, PALETTE_HEX } from '../render/palette'
import { artCanvas } from './artUnit'
import { element, setText } from './dom'
import { SWARM_PICTURE_TIP } from './swarmText'
import { attachElementTip, type TipLayer } from './tooltip'
import { SWARM_ART, SWARM_COLLECTORS, SWARM_EMPTY_HEX, SWARM_RING_R, SWARM_STAR_R, SWARM_STAR_TONES } from './swarmRow.constants'

/* The star card's swarm row (W5): what share of the star's light is caught, as words and a picture. */
export interface SwarmCardView {
  share: number
  /* The builder's hue, null for an abandoned swarm (its ring is grey). */
  hue: string | null
  title: string
  by: string
}

/* The picture: the star, dimmer and redder as more is caught, inside a ring of collector dots filled clockwise from the top to the share, in the builder's hue; the empty part of the ring is a faint grey. */
export function drawSwarm(canvas: HTMLCanvasElement, view: SwarmCardView): void {
  const ctx = canvas.getContext('2d')
  if (ctx === null) {
    return
  }
  const n = SWARM_ART
  const c = (n - 1) / 2
  ctx.clearRect(0, 0, n, n)
  const tone = SWARM_STAR_TONES[Math.min(SWARM_STAR_TONES.length - 1, Math.floor(view.share * SWARM_STAR_TONES.length))]
  ctx.fillStyle = PALETTE_HEX[tone]
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if ((x - c) ** 2 + (y - c) ** 2 <= SWARM_STAR_R * SWARM_STAR_R) {
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  const filled = Math.round(view.share * SWARM_COLLECTORS)
  for (let k = 0; k < SWARM_COLLECTORS; k++) {
    const a = (k / SWARM_COLLECTORS) * 2 * Math.PI - Math.PI / 2
    ctx.fillStyle = k < filled ? (view.hue ?? PALETTE_HEX[C.slate]) : SWARM_EMPTY_HEX
    ctx.fillRect(Math.round(c + SWARM_RING_R * Math.cos(a)), Math.round(c + SWARM_RING_R * Math.sin(a)), 1, 1)
  }
}

export class SwarmRow {
  readonly root: HTMLDivElement
  private readonly canvas: HTMLCanvasElement
  private readonly title: HTMLSpanElement
  private readonly by: HTMLSpanElement
  private sig = ''

  constructor(tips: TipLayer | null) {
    this.root = element('div', 'line card-swarm')
    this.root.hidden = true
    this.canvas = element('canvas', 'card-swarm-pic')
    artCanvas(this.canvas, SWARM_ART)
    this.canvas.dataset.tip = SWARM_PICTURE_TIP
    if (tips !== null) {
      attachElementTip(tips, this.canvas, false)
    }
    const words = element('span', 'card-swarm-words')
    this.title = element('span', 'card-swarm-title')
    this.by = element('span', 'card-swarm-by')
    words.append(this.title, this.by)
    this.root.append(this.canvas, words)
  }

  show(view: SwarmCardView | null): void {
    this.root.hidden = view === null
    if (view === null) {
      return
    }
    const sig = `${view.title}|${view.by}|${view.hue}|${Math.round(view.share * SWARM_COLLECTORS)}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    setText(this.title, view.title)
    setText(this.by, view.by)
    this.root.style.setProperty('--civ-hue', view.hue ?? PALETTE_HEX[C.slate])
    drawSwarm(this.canvas, view)
  }
}
