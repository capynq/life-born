import { DISC_AGE_SHOWN } from '../render/birthDisc/disc.constants'
import { discOf, discStands, type BirthDisc } from '../render/birthDisc/discBook'
import { DiscStill } from '../render/birthDisc/discStill'
import { stageOf } from '../render/birthDisc/discStage'
import { Framebuffer } from '../render/framebuffer'
import { rampIndex } from '../render/dither'
import { C, PALETTE_ABGR } from '../render/palette'
import { drawSmallRing } from '../render/smallRing'
import { ringSpecFor } from '../surface/rings'
import { discAgeOf } from '../systems/birthDisc'
import type { PlanetSpec } from '../systems/types'
import { artCanvas } from './artUnit'
import { DISC_TEXT as T, discTip, discWide, SATURN_RINGS_AU } from './birthDiscText.constants'
import { type LadderState, type LadderStepView, ladderWord } from './cardLadder'
import { formatCount, formatSignificant } from './describeFormat'
import type { CardLines } from './describeKind'
import type { PlanetCardLines } from './describePlanet'
import { lowerFirst } from './sentence'

/* What the card says of a giant with its birth disc: its word, its line of story, how wide the disc is, and the four ages of a disc as pictures of this one. */

const PICTURE = { w: 22, h: 14, alone: 5 } as const
const LIGHT = { x: -1, y: 0 }
const BALL = [C.rust, C.ochre, C.desert, C.sand]

let shown: { m0: number; pictures: HTMLCanvasElement[] } | null = null

/* A small ball lit from the left. */
function paintBall(fb: Framebuffer, cx: number, cy: number, r: number): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = (x + 0.5 - cx) / r
      const dy = (y + 0.5 - cy) / r
      const up = 1 - dx * dx - dy * dy
      if (up >= 0) {
        fb.pixels[y * fb.width + x] = rampIndex(BALL, Math.min(1, Math.max(0, 0.45 * Math.sqrt(up) - 0.75 * dx + 0.2)), x, y)
      }
    }
  }
}

function paintAge(disc: BirthDisc, planet: PlanetSpec, age: number): Framebuffer {
  const fb = new Framebuffer(PICTURE.w, PICTURE.h)
  fb.clear(C.void)
  const cx = PICTURE.w / 2
  const cy = PICTURE.h / 2
  if (age < DISC_AGE_SHOWN.length) {
    const stage = stageOf(DISC_AGE_SHOWN[age])
    const still = new DiscStill()
    const r = still.ofGiant({ ...disc, stage }, planet, PICTURE.w, PICTURE.alone)
    still.lay(fb, cx, cy, disc, stage, false, LIGHT, 'far')
    paintBall(fb, cx, cy, r)
    still.lay(fb, cx, cy, disc, stage, false, LIGHT, 'near')
  } else {
    const ring = ringSpecFor(planet, 'gas-giant')
    if (ring !== null) {
      drawSmallRing(fb, cx, cy, PICTURE.alone, ring, LIGHT, false)
    }
    paintBall(fb, cx, cy, PICTURE.alone)
    if (ring !== null) {
      drawSmallRing(fb, cx, cy, PICTURE.alone, ring, LIGHT, true)
    }
  }
  return fb
}

function canvasOf(fb: Framebuffer): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  artCanvas(canvas, fb.width, fb.height)
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    const image = ctx.createImageData(fb.width, fb.height)
    const out = new Uint32Array(image.data.buffer)
    fb.pixels.forEach((ink, at) => {
      out[at] = PALETTE_ABGR[ink]
    })
    ctx.putImageData(image, 0, 0)
    canvas.addEventListener('contextrestored', () => ctx.putImageData(image, 0, 0))
  }
  return canvas
}

function picturesOf(disc: BirthDisc, planet: PlanetSpec): HTMLCanvasElement[] {
  if (shown?.m0 !== planet.m0) {
    shown = { m0: planet.m0, pictures: T.ages.map((_, age) => canvasOf(paintAge(disc, planet, age))) }
  }
  return shown.pictures
}

/* What a card says of a body with no star in the disc it was born in, by the name it has in the rare list; as it was for one without. */
export function loneDiscLines(lines: CardLines, name: string | null, lostWorld: boolean): CardLines {
  return name === null ? lines : { ...lines, kind: lostWorld ? lines.kind : name, remnant: lostWorld ? T.lost : T.dwarf }
}

function tipOf(age: number, { moons }: PlanetSpec, ringed: boolean): string {
  if (age === 1 && moons.length === 0) {
    return T.noMoons
  }
  return age === 3 && ringed ? T.ringLeft : T.ages[age]
}

/* Tells `lines` of the giant's birth disc and returns its four ages as steps, none for a world without one. */
export function birthDiscCard(lines: PlanetCardLines, planet: PlanetSpec): LadderStepView[] {
  const disc = discOf(planet)
  if (!discStands(disc)) {
    return []
  }
  const now = discAgeOf(disc.part)
  const wide = 2 * disc.reach
  const au = formatSignificant(wide)
  lines.cls = `${T.young} ${lowerFirst(lines.cls)}`
  lines.mark = {
    story: now === 1 && planet.moons.length === 0 ? T.noMoons : T.story[Math.min(now, T.story.length - 1)],
    chip: { label: T.label, text: discWide(au), tip: discTip(au, formatCount(Number((wide / SATURN_RINGS_AU).toPrecision(2)))) },
  }
  const ringed = ringSpecFor(planet, 'gas-giant') !== null
  return picturesOf(disc, planet).map((picture, age) => {
    const state: LadderState = age < now ? 'on' : age === now ? 'now' : 'off'
    return { icon: '', picture, state, tip: tipOf(age, planet, ringed) + ladderWord(state) }
  })
}
