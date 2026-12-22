import { PALETTE_RGB } from '../../render/palette'
import { Rng } from '../../sim/rng'
import { STAGE } from '../../systems/civ/config'
import { BODIES } from './bodies'
import { dress, trim } from './clothes'
import { BODY_YAW, BREATH_DROP, CRACK_INK, FACE_H as H, FACE_W as W, GONE_GREYS, GREY_POWER, GREY_STEPS, NO_INK, type FaceFrame } from './faces.constants'
import { drawHome } from './homeView'
import { FaceKit, type FaceLook } from './kit'
import { Paper } from './paper'
import { Sculptor } from './sculptor'
import { drawShip } from './shipView'
import { ball, turned, type Pose } from './solids'
import { stampEye } from './stamps'

/* Draws one frame of a portrait in steps, so a tick can stop between any two of them; the last value is the picture as palette inks. */

const SHADE_ROWS = 6
const drawnStage = (look: FaceLook): number => Math.min(look.stage, STAGE.inward)
const fromSpace = (look: FaceLook): boolean => drawnStage(look) === STAGE.starfaring

/* What is behind the people; the same for every frame of a look. */
export function viewOf(look: FaceLook): Uint8Array {
  const paper = new Paper()
  const rng = new Rng(look.seed * 31 + look.civ + 0x51ed)
  if (fromSpace(look)) {
    drawShip(paper, rng, look)
  } else {
    drawHome(paper, rng, look.home, drawnStage(look), look.hue)
  }
  return paper.ink
}

export function* sculpt(look: FaceLook, frame: FaceFrame, view: Uint8Array): Generator<void, Uint8Array> {
  const drop = frame === 'breath' ? BREATH_DROP : 0
  const rng = new Rng(Math.imul(look.seed + 1, 0x85ebca6b) ^ Math.imul(look.civ + 7, 0xc2b2ae35))
  const kit = new FaceKit(rng, look, frame === 'twitch' ? 1 : 0)
  BODIES[look.charge](kit)
  yield
  const sculptor = new Sculptor()
  const { shoulders } = kit
  const skin = kit.neckSkin ?? kit.skin
  const head: Pose = { turn: turned(kit.yaw, kit.pitch), at: [kit.at[0], kit.at[1] + drop, 0] }
  const body: Pose = { turn: turned(BODY_YAW), at: [W / 2, H + drop, -7] }
  if (kit.dressed) {
    dress(sculptor, body, shoulders, look, skin)
  }
  if (shoulders.neck > 0) {
    sculptor.add({ solids: [ball(0, -(shoulders.high + 10), 0, shoulders.neck, 11, shoulders.neck)], skin: { ramp: skin }, melt: 3, on: 'body' }, body)
  }
  yield
  for (const part of kit.parts) {
    sculptor.add(part, part.on === 'head' ? head : body)
    yield
  }
  for (let y = 0; y < H; y += SHADE_ROWS) {
    sculptor.shade(y, y + SHADE_ROWS)
    yield
  }
  sculptor.clean()
  yield
  sculptor.clean()
  yield
  sculptor.outline()
  yield
  sculptor.colour(fromSpace(look))
  yield
  if (kit.dressed) {
    trim(sculptor, body, shoulders, look)
  }
  for (const draw of kit.over) {
    draw(sculptor, head)
  }
  for (const eye of kit.eyes) {
    stampEye(sculptor, head, eye, kit.skin, frame === 'blink' || look.gone)
  }
  const picture = sculptor.ink.map((ink, i) => (ink === NO_INK ? view[i] : ink))
  return look.gone ? faded(picture, look.civ) : picture
}

/* Every ink's grey, by how bright it is. */
const GREY_OF = Array.from({ length: PALETTE_RGB.length / 3 }, (_, ink) => {
  const light = ((0.3 * PALETTE_RGB[ink * 3] + 0.59 * PALETTE_RGB[ink * 3 + 1] + 0.11 * PALETTE_RGB[ink * 3 + 2]) / 256) ** GREY_POWER
  return GONE_GREYS[Math.min(GONE_GREYS.length - 1, Math.floor(light * GREY_STEPS))]
})

/* A gone people's picture: greys, and a crack from top to bottom with one branch. */
function faded(picture: Uint8Array, civ: number): Uint8Array {
  const out = picture.map((ink) => GREY_OF[ink])
  const rng = new Rng(civ)
  const put = (x: number, y: number, ink: number): void => {
    if (x >= 0 && x < W && y < H) {
      out[y * W + x] = ink
    }
  }
  let x = Math.floor(W * 0.62) + (civ % 7)
  for (let y = 0; y < H; y++) {
    if (y % 3 === 0) {
      x = Math.max(4, Math.min(W - 4, x + rng.int(-1, 2)))
    }
    put(x, y, CRACK_INK.dark)
    put(x + 1, y, CRACK_INK.lit)
    if (y === CRACK_INK.branchRow || y === CRACK_INK.branchRow + 1) {
      for (let i = 1; i < CRACK_INK.branchLength; i++) {
        put(x + i + 1, y + Math.floor(i / 2.4), y === CRACK_INK.branchRow ? CRACK_INK.dark : CRACK_INK.branch)
      }
    }
  }
  return out
}
