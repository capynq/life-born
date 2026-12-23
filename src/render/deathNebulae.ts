import { smoothstep } from './bangFx'
import { beltAt, breach, bump, byDirection, grainAt, haloAt, knotsAt, over, patchAt, raysOut, streaks, waveAt, type Paint, type Traits } from './deathForms'
import { EYE, HOURGLASS, LOBES, RING, SALTS } from './deathForms.constants'
import { threads } from './deathNoise'
import { HUE_FIRE, HUE_GAS, HUE_WIND } from './deathPaint.constants'

/* The four nebulae small stars leave. */

export function ringNebula(t: Traits): Paint {
  const turn = t.angle()
  const squash = t.in(RING.squash)
  const wall = t.in(RING.wall)
  const lump = t.in(RING.lump)
  const lumpScale = t.in(RING.lumpScale)
  const fill = t.in(RING.fill)
  const net = t.in(RING.net)
  const netGain = t.in(RING.netGain)
  const halo = t.has(RING.halo)
  const double = t.has(RING.double)
  const doubleAt = t.in(RING.doubleAt)
  const doubleTurn = t.in(RING.doubleTurn)
  const broken = t.has(RING.gap)
  const half = t.in(RING.gapHalf)
  const at = t.angle()
  const reach = t.in(RING.rays)
  const rayScale = t.in(RING.rayScale)
  const size = halo ? RING.haloSize : t.in(RING.size)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const [cos2, sin2] = [Math.cos(turn + doubleTurn), Math.sin(turn + doubleTurn)]
  return (out, x, y, r) => {
    const reachHere = size + lump * byDirection(x, y, r, lumpScale, salt[0])
    const e = Math.hypot(x * cos + y * sin, (y * cos - x * sin) / squash) / reachHere
    const grain = grainAt(x, y, salt[1])
    const stands = broken ? breach(x, y, r, at, half, salt[2]) : 1
    if (halo) {
      over(out, RING.haloShine * haloAt(x, y, r, size * squash, RING.haloTo, salt[3]) * (e > 1 ? 1 : 0), HUE_FIRE)
    }
    if (e < 1) {
      const threadsHere = threads(x, y, RING.netBulge * Math.sqrt(1 - e * e), net, salt[4], salt[5], RING.netSharp)
      over(out, (fill * (RING.fillMiddle + RING.fillOut * e * e) + netGain * threadsHere * (RING.netMiddle + RING.netOut * e)) * grain * (RING.leak + (1 - RING.leak) * stands), HUE_GAS)
    }
    const band = e > 1 ? bump(e, 1, wall * RING.wallOut) : bump(e, 1, wall * RING.wallIn)
    over(out, RING.shine * band * patchAt(x, y, RING.wallPatch, salt[6]) * grain * stands, e < 1 - wall * RING.gasFrom ? HUE_GAS : HUE_FIRE)
    if (double) {
      const e2 = Math.hypot(x * cos2 + y * sin2, (y * cos2 - x * sin2) / Math.max(RING.doubleSquash[0], squash * RING.doubleSquash[1])) / (reachHere * doubleAt)
      over(out, RING.doubleShine * bump(e2 + patchAt(x, y, RING.doubleWave, salt[2]), 1, RING.doubleWall) * patchAt(x, y, RING.doublePatch, salt[5]) * grain, HUE_WIND)
    }
    over(out, RING.rayShine * stands * raysOut(x, y, r, (e - 1) * reachHere, reach, rayScale, salt[7]), HUE_FIRE)
  }
}

export function eyeNebula(t: Traits): Paint {
  const turn = t.angle()
  const long = t.in(EYE.long)
  const tall = t.in(EYE.tall)
  const iris = t.in(EYE.iris)
  const irisWidth = t.in(EYE.irisWidth)
  const irisSquash = t.in(EYE.irisSquash)
  const wall = t.in(EYE.wall)
  const fibres = t.in(EYE.fibres)
  const fibreGain = t.in(EYE.fibreGain)
  const fill = t.in(EYE.fill)
  const pupil = t.in(EYE.pupil)
  const cross = t.has(EYE.cross)
  const crossTall = t.in(EYE.crossTall)
  const knots = t.has(EYE.knots)
  const tips = t.has(EYE.tips)
  const reach = t.in(EYE.rays)
  const rayScale = t.in(EYE.rayScale)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  /* How far out a point lies in an almond, 1 on its lids: it is what two circles share. */
  const almond = (u: number, v: number, a: number, h: number): number => {
    const round = (a * a + h * h) / (2 * h)
    return (Math.hypot(u, Math.abs(v) + round - h) - (round - h)) / h
  }
  return (out, x, y, r) => {
    const u = x * cos + y * sin
    const v = y * cos - x * sin
    const wave = waveAt(x, y, EYE.waves, salt[0])
    const e = almond(u, v, long, tall) + wave * EYE.lidWave
    const i = Math.hypot(u, v / irisSquash) / iris + EYE.irisWave * wave
    const grain = grainAt(x, y, salt[1])
    if (cross) {
      const c = almond(v, u, long * crossTall, tall * EYE.crossWide) + wave * EYE.crossWave
      over(out, EYE.crossShine * bump(c, 1, wall * EYE.crossWall) * grain, HUE_WIND)
      over(out, c < 1 ? fill * EYE.crossFill * grain : 0, HUE_WIND)
    }
    if (e < 1 && i > 1) {
      const run = streaks(x, y, r, fibres, EYE.fibreBend, EYE.fibreSharp, salt[2])
      over(out, (fill + fibreGain * run * smoothstep(EYE.fibreOut[0], EYE.fibreOut[1], e) + EYE.fillOut * e * e) * grain * patchAt(x, y, EYE.fillPatch, salt[7]), HUE_GAS)
    }
    if (knots && i > EYE.knotsFrom && e < EYE.knotsTo) {
      over(out, EYE.knotShine * knotsAt(x, y, r / long, EYE.knotCells, salt[3]), HUE_FIRE)
    }
    over(out, EYE.shine * bump(e, 1, e > 1 ? wall * EYE.wallOut : wall * EYE.wallIn) * patchAt(x, y, EYE.wallPatch, salt[4]) * grain, HUE_FIRE)
    over(out, EYE.irisShine * bump(i, 1, irisWidth / iris) * patchAt(x, y, EYE.irisPatch, salt[5]), HUE_WIND)
    if (i < 1) {
      over(out, pupil * grain * patchAt(x, y, EYE.pupilPatch, salt[7]), HUE_WIND)
    }
    if (tips) {
      over(out, EYE.tipShine * Math.exp(-(((Math.abs(u) - long * EYE.tipAt) / EYE.tipLong) ** 2) - (v / EYE.tipWide) ** 2), HUE_WIND)
    }
    over(out, EYE.rayShine * raysOut(x, y, r, (e - 1) * tall, reach, rayScale, salt[6]), HUE_FIRE)
  }
}

export function lobedNebula(t: Traits): Paint {
  const turn = t.angle()
  const long = t.in(LOBES.long)
  const wide = t.in(LOBES.wide)
  const uneven = t.in(LOBES.uneven)
  const bend = t.in(LOBES.bend)
  const wall = t.in(LOBES.wall)
  const fill = t.in(LOBES.fill)
  const net = t.in(LOBES.net)
  const netGain = t.in(LOBES.netGain)
  const belt = t.has(LOBES.belt)
  const beltSize = t.in(LOBES.beltSize)
  const second = t.has(LOBES.second)
  const secondTurn = t.in(LOBES.secondTurn)
  const secondSize = t.in(LOBES.secondSize)
  const reach = t.in(LOBES.rays)
  const rayScale = t.in(LOBES.rayScale)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const axis = (a: number): readonly [number, number] => [Math.cos(a), Math.sin(a)]
  const first = axis(turn)
  const other = axis(turn + secondTurn)
  /* How far out a point lies in a pair of bubbles, 1 on their skins: each is narrow at the waist and round at its end, and both bend the same way. */
  const depth = (x: number, y: number, [cos, sin]: readonly [number, number], length: number, width: number, wave: number): number => {
    const along = x * cos + y * sin
    const middle = (length * (along < 0 ? uneven : 1)) / 2
    const l = Math.abs(along)
    const across = y * cos - x * sin - bend * l * l
    const open = LOBES.neck + (1 - LOBES.neck) * smoothstep(0, LOBES.neckTo * middle, l)
    return Math.hypot((l - middle) / middle, across / (width * open * (along < 0 ? (1 + uneven) / 2 : 1))) + wave
  }
  return (out, x, y, r) => {
    const wave = waveAt(x, y, LOBES.waves, salt[0])
    const grain = grainAt(x, y, salt[1])
    const e = depth(x, y, first, long, wide, wave)
    const mesh = threads(x, y, LOBES.netAt, net, salt[2], salt[3], LOBES.netSharp)
    if (second) {
      const e2 = depth(x, y, other, long * secondSize, wide * LOBES.secondWide, wave)
      over(out, e2 < 1 ? fill * LOBES.secondFill * grain : 0, HUE_WIND)
      over(out, LOBES.secondShine * bump(e2, 1, wall) * grain * patchAt(x, y, LOBES.secondPatch, salt[6]), HUE_WIND)
    }
    if (e < 1) {
      over(out, (fill * (LOBES.fillMiddle + LOBES.fillOut * e * e) * patchAt(x, y, LOBES.fillPatch, salt[7]) + netGain * mesh * (LOBES.netMiddle + LOBES.netOut * e)) * grain, HUE_GAS)
    }
    over(out, LOBES.shine * bump(e, 1, e > 1 ? wall * LOBES.wallOut : wall * LOBES.wallIn) * patchAt(x, y, LOBES.wallPatch, salt[4]) * grain, HUE_FIRE)
    over(out, LOBES.rayShine * raysOut(x, y, r, (e - 1) * wide, reach, rayScale, salt[5]), HUE_FIRE)
    if (belt) {
      over(out, beltAt(x * first[0] + y * first[1], y * first[0] - x * first[1], 0, beltSize, salt[6]) * grain, HUE_WIND)
    }
  }
}

export function hourglassNebula(t: Traits): Paint {
  const turn = t.angle()
  const waist = t.in(HOURGLASS.waist)
  const flare = t.in(HOURGLASS.flare)
  const power = t.in(HOURGLASS.power)
  const long = t.in(HOURGLASS.long)
  const uneven = t.in(HOURGLASS.uneven)
  const wall = t.in(HOURGLASS.wall)
  const inner = t.has(HOURGLASS.inner)
  const innerAt = t.in(HOURGLASS.innerAt)
  const fill = t.in(HOURGLASS.fill)
  const streak = t.in(HOURGLASS.streaks)
  const streakGain = t.in(HOURGLASS.streakGain)
  const rings = t.has(HOURGLASS.rings)
  const ringAt = t.in(HOURGLASS.ringAt)
  const rungs = !rings && t.has(HOURGLASS.rungs)
  const rungStep = t.in(HOURGLASS.rungStep)
  const bend = t.in(HOURGLASS.bend)
  const belt = t.has(HOURGLASS.belt)
  const beltSize = t.in(HOURGLASS.beltSize)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const widthAt = (l: number): number => waist + flare * Math.pow(l, power)
  return (out, x, y, r) => {
    const along = x * cos + y * sin
    const across = y * cos - x * sin - bend * along * along
    const l = Math.abs(along)
    const reach = long * (along < 0 ? uneven : 1)
    const width = widthAt(l) + waveAt(x, y, HOURGLASS.waves, salt[0]) * (HOURGLASS.waveFrom + l)
    const e = Math.abs(across) / width
    const fade = smoothstep(reach, reach * HOURGLASS.fadeFrom, r)
    const grain = grainAt(x, y, salt[1])
    if (e < 1) {
      const run = streaks(along, across, r, streak, HOURGLASS.streakBend, HOURGLASS.streakSharp, salt[2])
      over(out, (fill * (HOURGLASS.fillMiddle + HOURGLASS.fillOut * e * e) + streakGain * run) * grain * fade, HUE_GAS)
      if (rungs) {
        const row = (l - HOURGLASS.rungBow * e * e) / rungStep
        const off = Math.abs(row - Math.round(row)) * rungStep
        over(out, row < HOURGLASS.rungFirst ? 0 : HOURGLASS.rungShine * bump(off, 0, HOURGLASS.rungWide) * patchAt(x, y, HOURGLASS.rungPatch, salt[7]) * fade, HUE_WIND)
      }
      if (inner) {
        over(out, HOURGLASS.innerShine * bump(Math.abs(across), width * innerAt, wall * HOURGLASS.innerWall) * grain * fade, HUE_WIND)
      }
    }
    over(out, HOURGLASS.shine * bump(Math.abs(across), width, Math.abs(across) > width ? wall * HOURGLASS.wallOut : wall) * patchAt(x, y, HOURGLASS.wallPatch, salt[3]) * grain * fade, HUE_FIRE)
    if (belt) {
      over(out, beltAt(along, across, 0, beltSize, salt[6]) * grain, HUE_WIND)
    }
    if (rings) {
      const at = ringAt * (along < 0 ? -uneven : 1)
      over(out, HOURGLASS.ringShine * beltAt(along, across, at, widthAt(Math.abs(at)), salt[5]) * grain, HUE_WIND)
    }
  }
}
