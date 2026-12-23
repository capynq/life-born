/* The HUD's one pixel unit (LB-127). Every picture in every window (portraits, strip slots, sprites, emblems, glyphs, button icons, sparklines, bars) shows its art at ART_UNIT CSS px per art pixel at UI scale 1, square. The style sheet reads it as --unit; one rule (`.art`) sizes each picture as its art size (--art-w, --art-h) times the unit, so no picture carries a hand-typed size. At other UI scales and device pixel ratios the unit is the scale times ART_UNIT snapped down to a whole number of device pixels, so pixels stay even and a full-width picture still fits its window. Pictures drawn inside the game canvas follow the canvas's own ART_SCALE instead. */

export const ART_UNIT = 2
/* The few picture sizes the HUD draws, in art pixels: a portrait (the card's top picture), a small picture (a strip slot, a saved row) and a sprite (every icon, on the buttons and in the windows). Emblems are 7 x 8 or 14 x 16 (civIcons), the morph glyph 8 x 8. */
export const PORTRAIT_ART = 72
export const SMALL_ART = 21
export const SPRITE_ART = 10

/* The unit in CSS px for a UI scale and a device pixel ratio: whole device pixels, at least one, never above the scaled unit. */
export function artUnitPx(scale: number, ratio: number): number {
  const dpr = ratio > 0 && Number.isFinite(ratio) ? ratio : 1
  const device = Math.max(1, Math.floor(ART_UNIT * scale * dpr + 1e-6))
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

/* Any picture element (a sprite, an emblem, a glyph) declared as w x h art pixels. */
export function artBox(node: HTMLElement | SVGElement, w: number, h: number = w): void {
  node.classList.add('art')
  node.style.setProperty('--art-w', String(w))
  node.style.setProperty('--art-h', String(h))
}

/* A picture that follows text (the card name's pencil) starts where the text ends, at a fraction of a pixel: a margin after the text makes up the fraction, so the picture sits on a whole device pixel. Redone whenever the text's box changes (a new name, the font, the UI scale). */
export function wholeAfter(text: HTMLElement, picture: HTMLElement): void {
  if (typeof ResizeObserver === 'undefined') {
    return
  }
  const snap = (): void => {
    const ratio = ratioNow()
    const held = Number.parseFloat(text.style.marginRight) || 0
    const at = (picture.getBoundingClientRect().left - held) * ratio
    const rest = (Math.ceil(at - 1e-3) - at) / ratio
    const next = rest > 1e-3 ? `${rest}px` : ''
    if (text.style.marginRight !== next) {
      text.style.marginRight = next
    }
  }
  new ResizeObserver(snap).observe(text)
}

const roots = new Map<HTMLElement, number>()
let watching = false

function ratioNow(): number {
  return typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
}

/* A place in CSS px, moved to the nearest whole device pixel. */
export function wholePx(v: number): number {
  const ratio = ratioNow()
  return Math.round(v * ratio) / ratio
}

function write(root: HTMLElement, scale: number): void {
  const ratio = ratioNow()
  const unit = artUnitPx(scale, ratio)
  root.style.setProperty('--unit', `${unit}px`)
  root.style.setProperty('--dp', `${1 / ratio}px`)
  root.style.setProperty('--odd-u', `${(Math.round(unit * ratio) % 2) / ratio}px`)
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

/* The one writer of --unit, called with the UI scale wherever the scale is applied. */
export function applyArtUnit(root: HTMLElement, scale: number): void {
  roots.set(root, scale)
  write(root, scale)
  watchRatio()
}
