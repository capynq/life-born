/* The info card's one pixel unit (LB-127). Every picture on the card (canvases, sprites, emblems, glyphs, sparklines, bars) shows its art at CARD_UNIT CSS px per art pixel at UI scale 1, square. The style sheet reads it as --card-unit; one rule sizes each picture as its art size (--art-w, --art-h) times the unit, so no picture carries a hand-typed size. At other UI scales and device pixel ratios the unit is the scale times CARD_UNIT snapped down to a whole number of device pixels, so pixels stay even and a full-width picture still fits the card. */

export const CARD_UNIT = 2
export const SPRITE_ART = 9

/* The unit in CSS px for a UI scale and a device pixel ratio: whole device pixels, at least one, never above the scaled unit. */
export function cardUnitPx(scale: number, ratio: number): number {
  const dpr = ratio > 0 && Number.isFinite(ratio) ? ratio : 1
  const device = Math.max(1, Math.floor(CARD_UNIT * scale * dpr + 1e-6))
  return device / dpr
}

/* A canvas drawn at w x h art pixels: its backing store is the art and the style sheet sizes it from the unit. */
export function artCanvas(canvas: HTMLCanvasElement, w: number, h: number = w): void {
  if (canvas.width !== w) {
    canvas.width = w
  }
  if (canvas.height !== h) {
    canvas.height = h
  }
  artBox(canvas, w, h)
}

/* Any card picture element (a sprite, an emblem, a glyph) declared as w x h art pixels. */
export function artBox(node: HTMLElement | SVGElement, w: number, h: number = w): void {
  node.classList.add('art')
  node.style.setProperty('--art-w', String(w))
  node.style.setProperty('--art-h', String(h))
}

const roots = new Map<HTMLElement, number>()
let watching = false

function ratioNow(): number {
  return typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
}

function write(root: HTMLElement, scale: number): void {
  root.style.setProperty('--card-unit', `${cardUnitPx(scale, ratioNow())}px`)
}

/* Browser zoom and a move to another screen change the device pixel ratio: the unit follows. */
function watchRatio(): void {
  if (watching || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return
  }
  watching = true
  const listen = (): void => {
    const query = window.matchMedia(`(resolution: ${ratioNow()}dppx)`)
    query.addEventListener(
      'change',
      () => {
        for (const [root, scale] of roots) {
          write(root, scale)
        }
        listen()
      },
      { once: true },
    )
  }
  listen()
}

/* The one writer of --card-unit, called with the UI scale wherever the scale is applied. */
export function applyCardUnit(root: HTMLElement, scale: number): void {
  roots.set(root, scale)
  write(root, scale)
  watchRatio()
}
