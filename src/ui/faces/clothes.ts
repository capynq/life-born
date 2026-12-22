import { edgeInk, fillInk, routeInk, shadeInk, tintInk, washInk } from '../../render/civInk'
import { C } from '../../render/palette'
import { STAGE } from '../../systems/civ/config'
import { SASH, STAGE_TRIMS, WRAPS } from './clothes.constants'
import { FACE_H as H, FACE_W as W } from './faces.constants'
import type { FaceLook, Shoulders } from './kit'
import type { Marking, Sculptor } from './sculptor'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, tube, type Pose, type Solid } from './solids'

/* What a people wears (LB-134): a wrap, a tunic, a town coat, a space suit, a star robe, or the soft robe of those who stayed home. The cloth is the people's map hue; its skin never is. The body stands on the picture's foot: x across, y up from it below 0. */

export const clothOf = (hue: number): Ramp => (hue < 0 ? SKINS.slate : [washInk(hue), tintInk(hue), fillInk(hue), routeInk(hue), edgeInk(hue)])
const plainClothOf = (hue: number): Ramp => (hue < 0 ? SKINS.slate : [washInk(hue), washInk(hue), tintInk(hue), shadeInk(hue), routeInk(hue)])

const torso = ({ wide, high }: Shoulders): Solid[] => [ball(0, 7, 0, wide, 13 + high, 10), ...bothSides((s) => [ball(s * wide * 0.68, 4, 0, wide * 0.4, high + 6, 8)])]
const collar = (rx: number, y: number, r: number): Solid[] => around(30, (a) => ball(Math.sin(a) * rx, y + Math.cos(a) * rx * 0.28, Math.cos(a) * rx * 0.7, r))

interface Tailor {
  shoulders: Shoulders
  /* The shoulders' top and the collar's half width. */
  top: number
  neck: number
  bright: Ramp
  plain: Ramp
  skin: Ramp
  /* This people's cut, a whole number. */
  cut: number
  sew(solids: readonly Solid[], ramp: Ramp, melt: number, mark?: Marking): void
}

function wrap({ shoulders, top, neck, bright, skin, cut, sew }: Tailor): void {
  const side = cut % 8 < 4 ? 1 : -1
  sew(torso(shoulders), SKINS[WRAPS[cut % WRAPS.length]], 4, (x, y) => {
    const below = x * side * 0.75 - y + top * 0.55
    return below > 1.5 ? skin : below > -0.8 ? bright : undefined
  })
  if (shoulders.neck > 0) {
    sew(tube([[-neck - 1, top + 3, 4], [-neck + 2, top + 8, 9], [0, top + 11, 11], [neck - 2, top + 8, 9], [neck + 1, top + 3, 4]], 0.95), SKINS.bone, 0.1)
  }
}

function tunic({ shoulders, top, neck, bright, plain, skin, sew }: Tailor): void {
  sew(torso(shoulders), plain, 4, (x, y) => {
    const below = y - top - 9 + Math.abs(x) * 0.9
    return below < 0 ? skin : below < 2 ? SKINS.bone : below < 4 ? bright : Math.abs(x) < 1.2 ? SKINS.bone : undefined
  })
  sew(bothSides((s) => tube([[s * shoulders.wide * 0.8, top + 6, 3], [s * shoulders.wide * 0.55, top + 3, 5], [s * neck, top + 1, 5]], 3, 2.2)), bright, 1.5)
}

function townCoat({ shoulders, top, neck, bright, cut, sew }: Tailor): void {
  sew(torso(shoulders), SKINS.slate, 4, (x, y) => {
    const lapel = Math.abs(x) - (y - top) * 0.42
    return lapel < -1 ? SKINS.bone : lapel < 2.4 ? SKINS.grey : undefined
  })
  if (cut % 3 === 0) {
    sew(collar(neck + 1, top + 2, 2.6), bright, 1.5)
    sew(tube([[1, top + 6, 9], [3, top + 11, 11], [2.5, top + 18, 11]], 2.6, 3.2), bright, 1.5)
  } else if (cut % 3 === 1) {
    sew(collar(neck, top + 1.5, 1.9), SKINS.bone, 1)
    sew([...bothSides((s) => [ball(s * 3.6, top + 8, 9, 3.6, 2.8, 2, { roll: s * -0.3 })]), ball(0, top + 8, 10, 1.5)], bright, 0.3)
  } else {
    sew(collar(neck + 4, top + 4.5, 3.4), SKINS.brown, 1.2)
    sew([ball(0, top + 10.4, 11, 2)], bright, 0.4)
  }
}

function spaceSuit({ shoulders, top, neck, bright, sew }: Tailor): void {
  sew(torso(shoulders), SKINS.pale, 4, (x) => (Math.abs(Math.abs(x) - shoulders.wide * 0.66) < 1.6 ? bright : undefined))
  sew([ball(0, top + 11.4, 9.4, 6.5, 3, 2.5)], SKINS.grey, 1)
  sew(collar(neck + 3, top + 2, 2.3), SKINS.iron, 1.2, (_x, y) => (y > top + 5.2 ? bright : undefined))
}

function starRobe({ shoulders, top, neck, bright, plain, cut, sew }: Tailor): void {
  if (cut % 3 === 0) {
    sew(torso(shoulders), plain, 4, (x) => (Math.abs(x) < 1.1 ? SKINS.gold : Math.abs(x) < 2.6 ? bright : undefined))
    sew(bothSides((s) => [ball(s * shoulders.wide * 0.68, top + 7, 2, shoulders.wide * 0.42, 5, 8, { roll: s * 0.35 })]), bright, 1)
    sew([...collar(neck + 1.5, top + 3, 2), ...collar(neck + 2.5, top, 1.8)], bright, 1.5, (_x, y) => (y < top - 0.6 ? SKINS.gold : undefined))
  } else if (cut % 3 === 1) {
    sew(torso(shoulders), bright, 4, (x, y) => {
      const across = x * 0.8 - (y - top - 9)
      return across > 2.4 ? plain : across > 0.2 ? SKINS.gold : undefined
    })
    sew(collar(neck + 0.6, top + 2, 1.9), plain, 1.2, (_x, y) => (y < top + 0.6 ? SKINS.gold : undefined))
  } else {
    sew(torso(shoulders), SKINS.slate, 4, (x, y) => (Math.abs(Math.abs(x) - 3.4) < 0.7 && y > top + 9 ? bright : undefined))
    sew([ball(0, top + 5.4, 0, shoulders.wide * 0.94, 6, 10.5)], bright, 1, (x, y) => (y - top - 8.4 + Math.abs(x) * 0.1 > 1.6 ? SKINS.gold : undefined))
    sew([...collar(neck + 1, top + 1, 1.9), ...collar(neck + 1.4, top - 1.4, 1.5)], plain, 1.5)
  }
}

function homeRobe({ shoulders, top, neck, bright, plain, sew }: Tailor): void {
  sew(torso(shoulders), bright, 4, (x, y) => (Math.abs(x + Math.sin(y * 0.3) * 1.5) % 8 < 1.4 ? plain : undefined))
  sew([...collar(neck + 2, top + 2, 3), ...collar(neck + 4, top + 5, 3)], SKINS.bone, 2)
}

const WORN: Readonly<Record<number, (tailor: Tailor) => void>> = {
  [STAGE.rising]: wrap,
  [STAGE.settled]: tunic,
  [STAGE.worldwide]: townCoat,
  [STAGE.spacefaring]: spaceSuit,
  [STAGE.starfaring]: starRobe,
  [STAGE.inward]: homeRobe,
}

const topOf = (shoulders: Shoulders): number => -(shoulders.high + 6)

export function dress(sculptor: Sculptor, pose: Pose, shoulders: Shoulders, look: FaceLook, skin: Ramp): void {
  const sew = (solids: readonly Solid[], ramp: Ramp, melt: number, mark?: Marking): void => sculptor.add({ solids, skin: { ramp, mark }, melt, on: 'body' }, pose)
  const cut = Math.imul(look.civ + look.seed * 7, 0x9e3779b1) >>> 20
  WORN[look.stage]?.({ shoulders, top: topOf(shoulders), neck: Math.max(6, shoulders.neck + 1.5), bright: clothOf(look.hue), plain: plainClothOf(look.hue), skin, cut, sew })
}

/* What is drawn on the finished clothes: lamps, a pin, beads, and the torn white sash of a breakaway over one shoulder. */
export function trim(sculptor: Sculptor, pose: Pose, shoulders: Shoulders, look: FaceLook): void {
  const top = Math.round(pose.at[1] + topOf(shoulders))
  const middle = Math.round(pose.at[0])
  const onBody = (x: number, y: number): boolean => sculptor.partAt(x, y)?.on === 'body'
  for (const [x, y, ink] of STAGE_TRIMS[look.stage] ?? []) {
    if (onBody(middle + x, top + y)) {
      sculptor.put(middle + x, top + y, ink)
    }
  }
  if (!look.brokeAway) {
    return
  }
  const band = clothOf(look.hue)[3]
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const across = (x - middle) * SASH.slope + (top + SASH.drop - y)
      const tear = ((Math.imul(Math.floor(x / 2) + look.civ, 0x9e3779b1) >>> 28) % 3) * SASH.tear
      if (across >= SASH.upper || across <= tear - SASH.lower - 1 || !onBody(x, y)) {
        continue
      }
      const tone = sculptor.tone[y * W + x]
      sculptor.put(x, y, across > SASH.upper - 1 ? band : across < tear - SASH.lower + 0.4 ? C.steel : tone <= 1 ? C.haze : tone === 2 ? C.mist : C.white)
    }
  }
}
