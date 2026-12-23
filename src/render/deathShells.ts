import { smoothstep } from './bangFx'
import { billows, breach, bump, byDirection, grainAt, haloAt, knotsAt, over, patchAt, raysOut, streaks, type Paint, type Traits } from './deathForms'
import { CRAB, FAINT, FLUFF, LEAN_FROM, SALTS, TORN } from './deathForms.constants'
import { noise3, threads } from './deathNoise'
import { HUE_FIRE, HUE_GAS, HUE_WIND, LIMB_MIN } from './deathPaint.constants'

/* The three clouds of stars that blew up. */

export function crab(t: Traits): Paint {
  const squash = t.in(CRAB.squash)
  const turn = t.angle()
  const long = t.in(CRAB.long)
  const web = t.in(CRAB.web)
  const lump = t.in(CRAB.lump)
  const lumpScale = t.in(CRAB.lumpScale)
  const hollow = t.in(CRAB.hollow)
  const glow = t.in(CRAB.glow)
  const lean = t.in(CRAB.lean)
  const side = t.angle()
  const reach = t.in(CRAB.rays)
  const rayScale = t.in(CRAB.rayScale)
  const longScale = t.in(CRAB.longScale)
  const knots = t.has(CRAB.knots)
  const halo = t.has(CRAB.halo)
  const rim = t.in(CRAB.rim) * (halo ? CRAB.haloRim : 1)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const [cos, sin, sideX, sideY] = [Math.cos(turn), Math.sin(turn), Math.cos(side), Math.sin(side)]
  return (out, x, y, r) => {
    const along = x * cos + y * sin
    const across = (y * cos - x * sin) / squash
    const bulge = rim + lump * byDirection(x, y, r, lumpScale, salt[0])
    const q = Math.hypot(along, across) / bulge
    const heavy = 1 + (lean * (x * sideX + y * sideY)) / Math.max(r, LEAN_FROM)
    if (halo) {
      over(out, CRAB.haloShine * haloAt(x, y, r, bulge, CRAB.haloTo, salt[7]), HUE_WIND)
    }
    if (q >= 1) {
      over(out, CRAB.rayShine * heavy * raysOut(x, y, r, (q - 1) * bulge, reach, rayScale, salt[1]), HUE_FIRE)
      return
    }
    const z = Math.sqrt(1 - q * q)
    const nx = along / bulge
    const ny = across / bulge
    const near = threads(nx, ny, z, web, salt[2], salt[3], CRAB.sharp)
    const far = CRAB.far * threads(nx, ny, -z, web, salt[4], salt[3], CRAB.sharp)
    const run = streaks(x, y, r, longScale, CRAB.runBend, CRAB.sharp * CRAB.runSharp, salt[5])
    const net = Math.max(near, far) * (1 - long) + (run * CRAB.runShare + near * CRAB.webShare) * long
    const clear = smoothstep(hollow * CRAB.clearFrom, hollow + CRAB.clearTo, q)
    const shell = CRAB.rimShare * bump(q, CRAB.rimAt, CRAB.rimWidth) * patchAt(nx, ny, CRAB.shellPatch, salt[6])
    const lit = CRAB.face + CRAB.limb / Math.max(LIMB_MIN, z)
    over(out, glow * grainAt(x, y, salt[6]) * patchAt(nx, ny, CRAB.glowPatch, salt[4], z) * (CRAB.glowMiddle - CRAB.glowFalls * q) * clear, HUE_GAS)
    over(out, Math.max(net * lit * CRAB.gain, shell) * heavy * clear, HUE_FIRE)
    if (knots) {
      over(out, CRAB.knotShine * knotsAt(x, y, r / rim, CRAB.knotCells, salt[1]) * clear, HUE_WIND)
    }
  }
}

export function torn(t: Traits): Paint {
  const at = t.angle()
  const half = t.in(TORN.half)
  const rim = t.in(TORN.rim)
  const thick = t.in(TORN.thick)
  const arcs = Math.floor(t.in(TORN.arcs))
  const step = t.in(TORN.step)
  const shift = t.in(TORN.shift)
  const streak = t.in(TORN.streak)
  const reach = t.in(TORN.streamers)
  const streamScale = t.in(TORN.streamScale)
  const smoke = t.in(TORN.smoke)
  const smokeScale = t.in(TORN.smokeScale)
  const squash = t.in(TORN.squash)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const [cos, sin] = [Math.cos(at), Math.sin(at)]
  return (out, x, y, r) => {
    const along = x * cos + y * sin
    const across = (y * cos - x * sin) / squash
    const lump = TORN.lump * byDirection(x, y, r, TORN.lumpScale, salt[0])
    for (let k = 0; k < arcs; k++) {
      const size = rim * (1 - k * step) + lump * (1 - TORN.lumpFalls * k)
      const q = Math.hypot(along - shift * (k + 1), across)
      const inner = (size - q) / thick
      const wall = inner < 0 ? bump(q, size, TORN.edge) : Math.max(bump(q, size, thick * TORN.crest), TORN.gas * Math.max(0, 1 - inner))
      if (wall < FAINT && (k > 0 || q < size || q > size + reach)) {
        continue
      }
      const stands = 1 - breach(x, y, r, at + (k % 2 === 0 ? TORN.swing : -TORN.swing) * k, half * (1 - TORN.shorter * k), salt[1] + k)
      if (stands <= 0) {
        continue
      }
      const run = wall < FAINT ? 0 : TORN.streakShare * threads(x * TORN.streakAcross, y * TORN.streakAcross, q * streak, 1, salt[2] + k, salt[3], TORN.streakSharp) + TORN.netShare * threads(x, y, TORN.netAt, TORN.net, salt[6], salt[7], TORN.netSharp)
      over(out, TORN.gain * wall * stands * (TORN.runFloor + TORN.runGain * run) * (1 - TORN.dimmer * k), inner > TORN.gasFrom ? HUE_GAS : k === 1 ? HUE_WIND : HUE_FIRE)
      if (k === 0) {
        over(out, TORN.streamShine * stands * raysOut(x, y, r, q - size, reach, streamScale, salt[4]), HUE_FIRE)
      }
    }
    const q = r / rim
    const patch = q > TORN.smokeIn[0] && q < TORN.smokeOut[0] ? smoothstep(TORN.smokePatch[0], TORN.smokePatch[1], noise3(x * smokeScale, y * smokeScale, TORN.smokeAt, salt[5])) : 0
    if (patch > 0) {
      const wisp = threads(x, y, TORN.wispAt, smokeScale * TORN.wispScale, salt[6], salt[7], TORN.wispSharp)
      over(out, smoke * patch * (TORN.wispFloor + TORN.wispGain * wisp) * smoothstep(TORN.smokeOut[0], TORN.smokeOut[1], q) * smoothstep(TORN.smokeIn[0], TORN.smokeIn[1], q), HUE_GAS)
    }
  }
}

export function fluff(t: Traits): Paint {
  const rim = t.in(FLUFF.rim)
  const banks = Math.floor(t.in(FLUFF.banks))
  const step = t.in(FLUFF.step)
  const thick = t.in(FLUFF.thick)
  const billow = t.in(FLUFF.billow)
  const swell = t.in(FLUFF.swell)
  const body = t.in(FLUFF.body)
  const shells = t.in(FLUFF.shells)
  const lean = t.in(FLUFF.lean)
  const at = t.angle()
  const mix = t.in(FLUFF.mix)
  const patch = t.in(FLUFF.patch)
  const rimHalf = t.in(FLUFF.rimHalf)
  const salt = Array.from({ length: SALTS }, (_, k) => t.salt(k))
  const [cos, sin] = [Math.cos(at), Math.sin(at)]
  return (out, x, y, r) => {
    const q = r / rim
    if (q >= FLUFF.end) {
      return
    }
    const z = Math.sqrt(Math.max(0, 1 - q * q))
    const puff = billows(x, y, z * FLUFF.flat, billow, salt[0])
    const edge = q + swell * FLUFF.edgeSwell * (0.5 - puff)
    let shell = 0
    for (let k = 0; k < banks; k++) {
      const place = FLUFF.first - k * step + FLUFF.lump * byDirection(x, y, r, FLUFF.lumpScale, salt[1] + k)
      const off = q + swell * (0.5 - puff) - place
      shell = Math.max(shell, (1 - FLUFF.dimmer * k) * bump(off, 0, off > 0 ? thick : thick * FLUFF.inward))
    }
    const heavy = 1 + (lean * (x * cos + y * sin)) / Math.max(r, FLUFF.leanFrom)
    out.value = (body * (FLUFF.bodyFloor + FLUFF.bodyGain * puff) + shells * shell * (FLUFF.shellFloor + FLUFF.shellGain * puff)) * heavy * smoothstep(FLUFF.edge[0], FLUFF.edge[1], edge)
    out.hue = noise3(x * patch, y * patch, z, salt[3]) * FLUFF.mixPatch + FLUFF.mixPuff * puff + FLUFF.mixOut * (q - FLUFF.mixMiddle) > mix ? HUE_GAS : HUE_FIRE
    const stands = 1 - breach(x, y, r, at, rimHalf, salt[4])
    over(out, FLUFF.rimShine * bump(q, FLUFF.rimAt, FLUFF.rimWidth) * stands, HUE_WIND)
  }
}
