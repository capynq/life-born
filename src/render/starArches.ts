import { hash32 } from '../sim/rng'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ARCH, ARCH_AT, ARCH_STEPS, ARCHES_FROM_PX, AXIS_TILT, STAR_KINDS, STAR_SALT, WIND } from './closeStar.constants'
import type { StarSurfaceLook } from './closeStarLook'
import { groupsOf, type SpotGroup } from './starSpots'

/* What leaves a star: arches of gas over its spot groups, seen where they stand at the edge, and the thin streaks of a hot star's wind. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const CT = Math.cos(AXIS_TILT)
const ST = Math.sin(AXIS_TILT)

const part = (seed: number, salt: number): number => hash32(seed, salt) * UNIT

function arch(fb: Framebuffer, cx: number, cy: number, r: number, group: SpotGroup, i: number, look: StarSurfaceLook, turned: number, time: number): void {
  const kind = STAR_KINDS[look.kind].arch
  if (kind === null) {
    return
  }
  const { seed } = look
  const { inks } = kind
  const middle = group.lon - turned + group.r * 1.3
  const deep = Math.sin(-group.lat) * ST + Math.cos(group.lat) * Math.cos(middle) * CT
  if (deep < ARCH_AT.behind || Math.sqrt(Math.max(0, 1 - deep * deep)) < ARCH_AT.edge) {
    return
  }
  const sway = 1 + ARCH.sway * Math.sin((TAU * time) / ARCH.period + TAU * part(seed, STAR_SALT.sway + i))
  const tall = (ARCH.tall + ARCH.vary * part(seed, STAR_SALT.tall + i)) * kind.tall * sway
  const wide = Math.min(ARCH.widest, group.r * ARCH.wide + ARCH.foot)
  const lean = (part(seed, STAR_SALT.lean + i) - 0.5) * ARCH.lean
  const turn = ARCH.turnFrom + ARCH.turnMore * part(seed, STAR_SALT.turn + i)
  const [ca, sa] = [Math.cos(turn), Math.sin(turn)]
  const reach = r * (tall + wide)
  const footX = cx + r * Math.cos(group.lat) * Math.sin(middle)
  const footY = cy + r * (-Math.sin(group.lat) * CT - Math.cos(group.lat) * Math.cos(middle) * ST)
  if (footX + reach < 0 || footY + reach < 0 || footX - reach > fb.width || footY - reach > fb.height) {
    return
  }
  for (let s = 0; s < kind.strands; s++) {
    const high = tall * (1 - s * ARCH.lower)
    const half = (wide * (1 - s * ARCH.narrower)) / 2
    const steps = Math.ceil(r * Math.max(high, half) * ARCH_STEPS)
    const across = s === 0 ? Math.max(1, Math.round(r / ARCH.thickPx)) : 1
    for (let k = 0; k <= steps; k++) {
      const t = (k / steps) * Math.PI
      const lift = Math.sin(t)
      const up = 1 + high * lift
      const along = -Math.cos(t) * half
      const lon = middle + (along * ca) / Math.cos(group.lat)
      const lat = group.lat + along * sa + lean * high * lift
      const x = Math.cos(lat) * Math.sin(lon) * up
      const yb = -Math.sin(lat) * up
      const zb = Math.cos(lat) * Math.cos(lon) * up
      const y = yb * CT - zb * ST
      const d = Math.hypot(x, y)
      if (d < ARCH_AT.foot || (d < ARCH_AT.front && yb * ST + zb * CT < 0)) {
        continue
      }
      const flow = Math.sin(t * ARCH.waves - time * ARCH.flow + i * 2 + s)
      const ink = s >= 2 ? inks[flow > ARCH.inner ? 1 : 0] : inks[flow > ARCH.bright ? 2 : flow > ARCH.dim ? 1 : 0]
      const [px, py] = [Math.round(cx + x * r), Math.round(cy + y * r)]
      for (let a = 0; a < across; a++) {
        if (s === 0 || ARCH.cover - s * ARCH.thinner > bayer(px + a, py)) {
          fb.set(px + a, py, ink)
        }
      }
      if (k % ARCH.glowEvery === 0) {
        fb.emit(px, py, inks[1], ARCH.glow)
      }
    }
  }
}

export function drawArches(fb: Framebuffer, cx: number, cy: number, r: number, look: StarSurfaceLook, turned: number, time: number): void {
  /* No edge of it in view, no arch. */
  const corner = Math.hypot(Math.max(cx, fb.width - cx), Math.max(cy, fb.height - cy))
  if (r >= ARCHES_FROM_PX && corner > r * ARCH_AT.foot) {
    groupsOf(look).forEach((group, i) => arch(fb, cx, cy, r, group, i, look, turned, time))
  }
}

export function drawWind(fb: Framebuffer, cx: number, cy: number, r: number, look: StarSurfaceLook, time: number): void {
  if (look.kind !== 'blue' || r < ARCHES_FROM_PX) {
    return
  }
  const { seed } = look
  const count = Math.round(Math.min(WIND.most, WIND.streaks + r * WIND.perPx))
  for (let i = 0; i < count; i++) {
    const a = part(seed, STAR_SALT.streak + i) * TAU
    const out = (part(seed, STAR_SALT.start + i) + time * WIND.speed) % 1
    const from = r * (WIND.from + (WIND.to - WIND.from) * out)
    const length = r * (WIND.long + WIND.longer * part(seed, STAR_SALT.length + i)) * (1 - WIND.shrink * out)
    const ink = out < WIND.hot ? C.starWhiteBlue : out < WIND.warm ? C.starBlue : C.steel
    for (let q = 0; q < length; q++) {
      const x = Math.round(cx + Math.cos(a) * (from + q))
      const y = Math.round(cy + Math.sin(a) * (from + q))
      if (Math.min(1, out * WIND.begin) * (1 - out) > bayer(x, y) * WIND.cover) {
        fb.set(x, y, ink)
      }
    }
  }
}
