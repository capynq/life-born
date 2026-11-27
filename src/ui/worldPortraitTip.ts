import type { PlanetPortrait } from './portrait'
import { refreshElementTip, type TipLayer } from './tooltip'

/* Names what the pointer is over on a home world's portrait (LB-124 W4): the country under it, or in the Cities view the town, ahead of the portrait's own tip; keyboard focus names the largest countries. Off a home world the portrait keeps its tip. */
export type NameAtCell = (cell: number) => string

export class WorldPortraitTip {
  private nameAt: NameAtCell | null = null
  private summary = ''
  private readonly base: string

  constructor(
    private readonly portrait: PlanetPortrait,
    private readonly tips: TipLayer,
  ) {
    const canvas = portrait.canvas
    this.base = canvas.dataset.tip ?? ''
    canvas.addEventListener('pointermove', (event) => this.point(event))
    canvas.addEventListener('pointerleave', () => this.set(this.base))
    canvas.addEventListener('focus', () => this.set(this.summary === '' ? this.base : `${this.summary} · ${this.base}`))
  }

  show(nameAt: NameAtCell | null, summary: string): void {
    this.nameAt = nameAt
    this.summary = summary
    if (nameAt === null) {
      this.set(this.base)
    }
  }

  private point(event: PointerEvent): void {
    const canvas = this.portrait.canvas
    if (this.nameAt === null || canvas.clientWidth === 0) {
      return
    }
    const scale = this.portrait.artSize / canvas.clientWidth
    const name = this.nameAt(this.portrait.cellAtArt(event.offsetX * scale, event.offsetY * scale))
    this.set(name === '' ? this.base : `${name} · ${this.base}`)
  }

  private set(text: string): void {
    const canvas = this.portrait.canvas
    if (canvas.dataset.tip !== text) {
      canvas.dataset.tip = text
      refreshElementTip(this.tips, canvas)
    }
  }
}
