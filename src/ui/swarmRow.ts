import { PLATE_TABLES } from '../render/plateTables'
import { PLATE_COUNT } from '../render/plates.constants'
import type { PlateLook } from '../render/plateShell'
import { C, PALETTE_HEX } from '../render/palette'
import { artCanvas } from './artUnit'
import { element, setText } from './dom'
import { SWARM_PICTURE_TIP } from './swarmText'
import { paintPlates } from './swarmPortrait'
import { attachElementTip, type TipLayer } from './tooltip'
import { SWARM_ART, SWARM_BALL_R, SWARM_STAR_R, SWARM_STAR_HEX } from './swarmRow.constants'

/* The star card's swarm row (W5): what share of the star's light is caught, as words and a picture. */
export interface SwarmCardView {
  share: number
  /* The holder's hue, null for an abandoned swarm. */
  hue: string | null
  /* The same plates the map and the portrait draw. */
  plates: PlateLook
  title: string
  by: string
}

/* The picture as RGBA: the star inside its plates, drawn as the portrait above draws them; the bare star until the plate tables are built, so a card never waits on them. */
export function swarmPixels(view: SwarmCardView): Uint8ClampedArray<ArrayBuffer> {
  const n = SWARM_ART
  const c = (n - 1) / 2
  const px = new Uint8ClampedArray(n * n * 4)
  const rgb = [1, 3, 5].map((at) => parseInt(SWARM_STAR_HEX.slice(at, at + 2), 16))
  const star = (): void => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if ((x - c) ** 2 + (y - c) ** 2 <= SWARM_STAR_R * SWARM_STAR_R) {
          px.set([...rgb, 255], (y * n + x) * 4)
        }
      }
    }
  }
  if (PLATE_TABLES.ready) {
    paintPlates(view.plates, px, n, c, c, SWARM_BALL_R, SWARM_STAR_R, star)
  } else {
    star()
  }
  return px
}

function drawSwarm(canvas: HTMLCanvasElement, view: SwarmCardView): void {
  canvas.oncontextrestored = () => drawSwarm(canvas, view)
  canvas.getContext('2d')?.putImageData(new ImageData(swarmPixels(view), SWARM_ART, SWARM_ART), 0, 0)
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
    const sig = `${view.title}|${view.by}|${view.hue}|${Math.round(view.share * PLATE_COUNT)}|${view.plates.seed}|${view.plates.tone}|${view.plates.hue}|${PLATE_TABLES.ready}`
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
