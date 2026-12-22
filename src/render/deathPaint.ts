import { hash32 } from '../sim/rng'
import { clamp01, smoothstep } from './bangFx'
import { DEATH_SHAPES, PAINTING_SALT } from './death.constants'
import { noise3, threads } from './deathNoise'
import { EDGE, FINGER, HEART, HEAVY, HOURGLASS, HUE_FIRE, HUE_GAS, HUE_WIND, LEAN_FROM, LIMB_MIN, LOBES, NEAR_MIDDLE, NEBULA, PUFF, RIM_AT, SALTS, SQUASH, TORN, WALLS } from './deathPaint.constants'
import type { DeathShape } from './deathShape'

/* One texel of a death's painting: how strong the gas is there and which of the four colour ramps it takes. The painting spans -1.15 to 1.15 with the shell's edge near 0.9. */

export interface Texel {
  value: number
  hue: number
}

/* Everything one painting is made from, worked out once before its rows. */
export interface Brush {
  shape: DeathShape
  salt: readonly number[]
  heavy: number
  cos: number
  sin: number
  sideX: number
  sideY: number
  squash: number
}

const UINT32 = 4294967296
const TAU = Math.PI * 2

export function brushOf(shape: DeathShape, painting: number, count: number): Brush {
  const seed = hash32(DEATH_SHAPES.indexOf(shape) * 64 + painting, PAINTING_SALT)
  const share = count > 1 ? painting / (count - 1) : 0
  const turn = (TAU * hash32(seed, 1)) / UINT32
  const side = (TAU * hash32(seed, 2)) / UINT32
  return {
    shape,
    salt: Array.from({ length: SALTS }, (_, k) => hash32(seed, 16 + k)),
    heavy: shape === 'hole' ? HEAVY.holeFrom + HEAVY.holeSpan * share : HEAVY.neutronSpan * share,
    cos: Math.cos(turn),
    sin: Math.sin(turn),
    sideX: Math.cos(side),
    sideY: Math.sin(side),
    squash: SQUASH.from + (SQUASH.span * hash32(seed, 5)) / UINT32,
  }
}

const bump = (x: number, at: number, width: number): number => Math.exp(-(((x - at) / width) ** 2))

/* The torn shell of a star's collapse: threads on the near and far side of a ball, brightest at its limb, cold gas outside the hot. The heavier side pushes further out; the middle is clear, for the new neutron star draws its own wind and beams there, and round a black hole most of it is gone. */
function tornShell(out: Texel, b: Brush, x: number, y: number, r: number): void {
  const hole = b.shape === 'hole'
  const s = b.salt
  const inv = 1 / Math.max(r, NEAR_MIDDLE)
  const lean = (x * b.sideX + y * b.sideY) / Math.max(LEAN_FROM, r)
  const side = 1 + (hole ? TORN.holeLean : TORN.lean) * lean
  const lump = (noise3(x * inv * TORN.lumpScale + 5, y * inv * TORN.lumpScale, 1, s[0]) - 0.5) * TORN.lump
  const q = r / (RIM_AT + lump + (hole ? TORN.holeSwell * (side - 1) : 0))
  if (q >= 1) {
    fingers(out, b, x * inv, y * inv, q, side)
    return
  }
  const z = Math.sqrt(1 - q * q)
  const limb = 1 / Math.max(LIMB_MIN, z)
  const nx = x / RIM_AT
  const ny = y / RIM_AT
  const f = TORN.frequency + b.heavy
  const near = threads(nx, ny, z, f, s[0], s[1], TORN.threadSharp)
  const far = threads(nx, ny, -z, f, s[2], s[3], TORN.threadSharp)
  const fine = threads(nx, ny, z, f * TORN.fineScale, s[4], s[5], TORN.fineSharp)
  let v = (Math.max(near, far * TORN.farShare) * TORN.main + fine * TORN.fine) * (TORN.face + TORN.limb * limb) * side * (TORN.light + TORN.heavy * b.heavy) * (hole ? TORN.holeShare : 1)
  const hollow = hole ? TORN.holeHollow : TORN.hollow
  v *= smoothstep(hollow - TORN.clearIn, hollow + TORN.clearOut, q)
  out.hue = HUE_FIRE
  if (q > TORN.gasFrom && near < TORN.gasUnder) {
    out.hue = HUE_GAS
    v = Math.max(v, (q - TORN.gasFrom) * TORN.gasGain * (TORN.gasThin + (1 - TORN.gasThin) * noise3(nx * TORN.gasScale, ny * TORN.gasScale, z * TORN.gasScale, s[6])) * side)
  }
  out.value = v
}

/* Fingers of debris that outran the shell. */
function fingers(out: Texel, b: Brush, ux: number, uy: number, q: number, side: number): void {
  const split = 1 - Math.abs(2 * noise3(ux * FINGER.splits, uy * FINGER.splits, 5, b.salt[9]) - 1)
  const rise = Math.pow(noise3(ux * FINGER.rises, uy * FINGER.rises, 2, b.salt[7]), 3) * FINGER.height * side * split * split
  const k = rise / (1 + FINGER.soft * rise)
  const e = (q - 1) / (FINGER.reach + FINGER.reachPer * k)
  if (e < 1) {
    out.value = (1 - e) * (FINGER.base + k * FINGER.gain) * smoothstep(EDGE, EDGE - FINGER.fade, q * RIM_AT)
    out.hue = rise > FINGER.hot ? HUE_FIRE : HUE_GAS
  }
}

/* A white dwarf's explosion: the whole star burns, so the ball is round, full of puffs to the edge and has no fingers. */
function fluffyBall(out: Texel, b: Brush, x: number, y: number, r: number): void {
  const s = b.salt
  const inv = 1 / Math.max(r, NEAR_MIDDLE)
  const side = 1 + (PUFF.lean * (x * b.sideX + y * b.sideY)) / Math.max(LEAN_FROM, r)
  const q = r / (RIM_AT + (noise3(x * inv * TORN.lumpScale + 5, y * inv * TORN.lumpScale, 1, s[0]) - 0.5) * PUFF.lump)
  if (q >= 1) {
    return
  }
  const z = Math.sqrt(1 - q * q)
  const limb = 1 / Math.max(LIMB_MIN, z)
  const nx = x / RIM_AT
  const ny = y / RIM_AT
  const puff = noise3(nx * PUFF.coarse, ny * PUFF.coarse, z * PUFF.coarse, s[1]) * PUFF.coarseShare + noise3(nx * PUFF.fine, ny * PUFF.fine, z * PUFF.fine, s[2]) * PUFF.fineShare
  const back = noise3(nx * PUFF.back, ny * PUFF.back, -z * PUFF.back, s[3])
  const grain = noise3(nx * PUFF.grain, ny * PUFF.grain, z * PUFF.grain, s[4])
  out.value = (PUFF.floor + smoothstep(...PUFF.puffs, puff) * (PUFF.face + PUFF.limb * limb) + smoothstep(...PUFF.behind, back) * PUFF.behindShare) * (PUFF.grainFloor + PUFF.grainGain * grain) * (1 - smoothstep(PUFF.edgeFrom, 1, q) * PUFF.edgeLoss) * side
  out.hue = noise3(nx * PUFF.back, ny * PUFF.back, z * PUFF.back, s[5]) + PUFF.gasLean * (q - PUFF.gasAt) > PUFF.gasOver ? HUE_GAS : HUE_FIRE
  if (q > PUFF.rimFrom) {
    const rim = PUFF.rim * smoothstep(...PUFF.rimPatches, noise3(nx * PUFF.rimScale, ny * PUFF.rimScale, 0, s[6]))
    if (rim > out.value) {
      out.value = rim
      out.hue = HUE_WIND
    }
  }
}

/* How far out a point of a nebula lies, 1 at its wall, for each of the four shapes. */
function nebulaDepth(b: Brush, along: number, across: number, wobble: number): number {
  if (b.shape === 'ring') {
    return Math.hypot(along, across / WALLS.ringSquash) / (WALLS.ring + wobble)
  }
  if (b.shape === 'eye') {
    return Math.hypot(along / WALLS.eyeStretch, across / b.squash) / (WALLS.eye + wobble)
  }
  const l = Math.abs(along)
  if (l > WALLS.tip) {
    return 2
  }
  if (b.shape === 'lobes') {
    const width = LOBES.width * Math.sin(Math.min(Math.PI, Math.max(LOBES.from, l * LOBES.turn))) + LOBES.waist
    return Math.max(Math.abs(across) / (width + wobble * WALLS.wobble), l / WALLS.tip)
  }
  return Math.abs(across) / (HOURGLASS.waist + HOURGLASS.flare * l * l + HOURGLASS.slope * l + wobble * WALLS.wobble)
}

/* A small star's nebula: cold gas inside a hot wall, frayed rays outside it, and a bright belt where two halves meet. */
function nebula(out: Texel, b: Brush, x: number, y: number, r: number): void {
  const s = b.salt
  const along = x * b.cos + y * b.sin
  const across = -x * b.sin + y * b.cos
  const wobble = (noise3(x * NEBULA.wobbleScale, y * NEBULA.wobbleScale, 0, s[0]) - 0.5) * NEBULA.wobble
  const e = nebulaDepth(b, along, across, wobble)
  const grain = NEBULA.grainFloor + NEBULA.grainGain * noise3(x * NEBULA.grain, y * NEBULA.grain, 2, s[1])
  const fade = b.shape === 'hourglass' ? 1 - smoothstep(...HOURGLASS.open, Math.abs(along)) : 1
  const depth = e < 1 ? Math.sqrt(1 - e * e) : 0
  const net = threads(along * NEBULA.netScale, across * NEBULA.netScale, NEBULA.netDepth * depth, NEBULA.net, s[2], s[3], NEBULA.netSharp)
  if (e < NEBULA.insideTo) {
    const core = 1 - e
    const heart = b.shape === 'eye' ? HEART.eye * core * smoothstep(...HEART.patches, noise3(along * HEART.along, across * HEART.across, 1, s[4])) : HEART.other * core
    out.value = (NEBULA.floor + NEBULA.swell * e * e + NEBULA.netGain * net * (NEBULA.netCalm + (1 - NEBULA.netCalm) * e) + heart) * grain * fade * (b.shape === 'eye' && e < WALLS.eyeHole ? WALLS.eyeHoleShare : 1)
    out.hue = HUE_GAS
  }
  const wall = bump(e, NEBULA.wallAt, NEBULA.wallWidth) * (NEBULA.wall + NEBULA.wallNet * net + NEBULA.wallPatch * noise3(x * NEBULA.wallScale, y * NEBULA.wallScale, 4, s[5])) * grain * fade
  if (wall > out.value) {
    out.value = Math.min(fade, wall * NEBULA.wallShare)
    out.hue = e < NEBULA.gasTo ? HUE_GAS : HUE_FIRE
  }
  if (e > 1 && r < NEBULA.rayEnd) {
    const comb = NEBULA.comb + (1 - NEBULA.comb) * Math.sin(Math.atan2(y, x) * NEBULA.rays + noise3(x * NEBULA.combScale, y * NEBULA.combScale, 0, s[6]) * NEBULA.combBend)
    const ray = Math.max(0, 1 - (e - 1) / NEBULA.rayLength) * comb * NEBULA.ray * fade
    if (ray > out.value) {
      out.value = ray
      out.hue = HUE_FIRE
    }
  }
  if (b.shape === 'hourglass' || b.shape === 'lobes') {
    const belt = bump(Math.hypot(along / NEBULA.beltTilt, across), NEBULA.beltAt, NEBULA.beltWidth) * grain
    if (belt > out.value) {
      out.value = belt
      out.hue = HUE_FIRE
    }
  }
}

export function paintTexel(out: Texel, b: Brush, x: number, y: number): void {
  out.value = 0
  out.hue = HUE_FIRE
  const r = Math.hypot(x, y)
  if (r > EDGE) {
    return
  }
  if (b.shape === 'neutron' || b.shape === 'hole') {
    tornShell(out, b, x, y, r)
  } else if (b.shape === 'ia') {
    fluffyBall(out, b, x, y, r)
  } else {
    nebula(out, b, x, y, r)
  }
  out.value = clamp01(out.value)
}
