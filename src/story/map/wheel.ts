import { DRAW, WHEEL } from './map.constants'

/* The mouse's wheel, in notches since it was last asked: more than 0 draws the view back. */
export class Wheel {
  private turned = 0

  constructor(canvas: HTMLElement) {
    canvas.addEventListener('wheel', this.turn, { passive: false })
  }

  take(): number {
    const { turned } = this
    this.turned = 0
    return Math.max(-DRAW.most, Math.min(DRAW.most, turned))
  }

  private readonly turn = (e: WheelEvent): void => {
    e.preventDefault()
    this.turned += (e.deltaY * (e.deltaMode === 0 ? 1 : WHEEL.line)) / WHEEL.notch
  }
}
