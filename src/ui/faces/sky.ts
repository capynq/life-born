import { darker, ruled, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, tube, type V3 } from './solids'

/* Peoples of the sky's signs (LB-134): the sun, the moon, the star or the flame is the head itself. No noses. */

const IRISES = ['gold', 'sky', 'rose', 'moss'] as const

function stand(k: FaceKit, x: number, y: number, neck = 4.6): void {
  k.shoulders = { wide: k.of(17, 20), high: k.of(6, 8), neck }
  k.at = [x, y]
}

/* A ball of light with rays all round, in short and long turns or as waves. */
export function sun(k: FaceKit): void {
  const coat = k.coat('sun')
  const waves = k.shape('sun', 2) === 1
  const rays = k.accent(['orange', 'red', 'gold', 'coral'])
  const n = waves ? 9 : 14
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const long = (waves || i % 2 === 0 ? 23 : 17) + (i === 2 ? k.twitch * 2 : 0)
    const at = (out: number, bend: number): V3 => [Math.sin(a + bend) * out, -Math.cos(a + bend) * out, -5]
    k.head(tube(waves ? [at(9, 0), at(16, 0.2), at(long, -0.05)] : [at(9, 0), at(long, 0)], waves ? 4.4 : 3.6, 0.6), rays, 0.4)
  }
  k.head([ball(0, 0, 0, 13, 13, 12)], { ramp: coat, shine: 0.12, mark: (x, y) => (Math.hypot(x + 7, y + 8) < 1.8 || Math.hypot(x - 8, y - 7) < 1.5 ? rays : undefined) })
  k.mouth(5, 6, 12, 2.8, 0.05)
  k.eyePair(k.pick(['big', 'sleepy', 'round', 'bead']), 5.8, -1.6, 10.8, k.pickSkin(['orange', 'red', 'sky']))
  k.stampPair(9.4, 3.4, 8.4, 'cc cc', { c: rays[2] })
  stand(k, 28, 28)
}

const CRATERS: readonly V3[] = [[6, -9, 2.8], [-7, -9, 2], [-11, 2, 2.4], [10, 5, 2.2], [-4, 11, 2.4], [3, -13, 1.6]]

/* A cratered ball that is full, half dark, or a horned crescent about a dark face. */
export function moon(k: FaceKit): void {
  const coat = k.coat('moon')
  const phase = k.shape('moon', 3)
  if (phase === 2) {
    const dark = coat === SKINS.slate ? SKINS.pale : SKINS.slate
    k.head([ball(0, -1, -4, 18, 18, 8)], { ramp: coat, mark: (x, y) => (Math.hypot(x - 7, y + 4) < 14 ? SKINS.ink : undefined) })
    k.head([ball(3, 1, 2, 11.4, 12, 9)], dark)
    k.eyePair(k.pick(['lamp', 'big', 'owl']), 5.4, -0.6, 10, k.pickSkin(IRISES))
    k.mouth(7.4, 3, 9.6, 1.2, 0.1, dark[0])
    k.head([ball(-9, -15 - k.twitch, 4, 1.7)], { ramp: SKINS.glow, glow: true })
  } else {
    k.head([ball(0, 0, 0, 15, 15, 13)], { ramp: coat, mark: (x, y) => (phase === 1 && x > 4.4 + y * 0.2 ? darker(darker(coat)) : CRATERS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r) ? darker(coat) : undefined) })
    k.eyePair(k.pick(['sleepy', 'doe', 'big']), 5.8, -0.6, 11.6, k.pickSkin(IRISES))
    k.mouth(6.4, 4, 12.4, 1.8, 0.06)
  }
  stand(k, 28, 28)
}

/* A star of five to seven points, eyes wide in the middle of it. */
export function star(k: FaceKit): void {
  const coat = k.coat('star')
  const points = 5 + k.shape('star', 3)
  const tips = k.accent(['gold', 'rose', 'sky', 'pale'])
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2 + (i === 1 ? k.twitch * 0.08 : 0)
    const low = Math.abs(a - Math.PI) < 0.8
    const [x, y] = [Math.sin(a), -Math.cos(a)]
    k.head(tube([[x * 6, y * 6 - 2, -1], [x * (low ? 17 : 23), y * (low ? 17 : 22) - 2, -2]], low ? 6.5 : 7.4, 0.8), { ramp: coat, mark: (px, py) => (Math.hypot(px, py + 2) > 17 ? tips : undefined) }, 2)
  }
  k.head([ball(0, 0, 0, 10.8, 11, 10)], coat, 5)
  k.mouth(5.6, 4, 9.8, 2, 0.08)
  k.eyePair(k.pick(['big', 'round', 'goat', 'bead']), 5, -1.4, 9.2, k.pickSkin(IRISES))
  stand(k, 28, 30)
}

/* Two arms of light curling about a face with four eyes. */
export function spiral(k: FaceKit): void {
  const coat = k.coat('spiral')
  const glow = k.accent(['gold', 'sky', 'orange', 'rose'])
  const way = k.shape('spiral', 2) === 0 ? 1 : -1
  for (const s of [-1, 1]) {
    const arm = Array.from({ length: 9 }, (_, i): V3 => {
      const a = i * 0.42 + (s === 1 ? Math.PI : 0)
      const out = 8 + i * 1.9 + (s === 1 && i > 6 ? k.twitch * 1.4 : 0)
      return [Math.cos(a) * out * way, Math.sin(a) * out * 0.92 - 1, -4]
    })
    k.head(tube(arm, 5.6, 1.2), { ramp: glow, mark: (x, y) => ((Math.round(x * 3.1) + Math.round(y * 2.3)) % 11 === 0 ? SKINS.bone : undefined) }, 1)
  }
  k.head([ball(0, 0, 0, 11, 11, 10)], { ramp: coat, wet: true })
  k.eyePair(k.pick(['doe', 'big', 'bead']), 5.4, 0.4, 8.8, k.pickSkin(IRISES))
  k.stampPair(3.2, -5.4, 9.4, 'hp pp', { h: SKINS.glow[3], p: SKINS.ink[0] })
  k.mouth(6, 3, 9.6, 1.4, 0.08)
  stand(k, 28, 28)
}

/* A banded planet with its ring across it: eyes above the ring, mouth below. */
export function ringed(k: FaceKit): void {
  const coat = k.coat('ringed')
  const ring = k.accent(['gold', 'rose', 'sky', 'orange', 'pale'])
  const double = k.shape('ringed', 2) === 1
  const band = darker(coat)
  k.head([ball(0, 0, 0, 15, 14.4, 14)], { ramp: coat, mark: (x, y) => (Math.abs(y + 9) < 1.2 || Math.abs(y - 9.4) < 1.4 || Math.abs(y - 12.6 - Math.sin(x) * 0.3) < 0.6 ? band : undefined) })
  const hoop = (radius: number, thick: number): void => k.head(around(64, (a) => ball(Math.sin(a) * radius, 4.4 + Math.sin(a) * -2.4 - Math.sin(a) * k.twitch * 0.8, Math.cos(a) * radius, thick, thick * 0.8, thick)), ring, 0.4)
  hoop(20.6, 1.7)
  if (double) {
    hoop(24.6, 0.9)
  }
  k.eyePair(k.pick(['big', 'doe', 'sleepy', 'round']), 5.6, -4, 12.4, k.pickSkin(IRISES))
  k.mouth(10, 3.4, 10.4, 1.4, 0.06)
  k.yaw = -0.24
  k.pitch = 0.16
  stand(k, 28, 28)
}

const FLAME_CORE: Readonly<Record<'warm' | 'cold', Ramp>> = { warm: SKINS.gold, cold: SKINS.pale }

/* A drop of fire with a bright heart; its tongues lick up. */
export function flame(k: FaceKit): void {
  const coat = k.coat('flame')
  const forked = k.shape('flame', 2) === 1
  const t = k.twitch * 1.6
  const core = coat === SKINS.gold || coat === SKINS.sky ? FLAME_CORE.cold : FLAME_CORE.warm
  const tongues: readonly (readonly [number, number, number, number])[] = forked
    ? [[-9, -20, 6, -3], [9, -22, 6, 3], [0, -14, 6, 0]]
    : [[1, -29, 8.4, 2], [-10, -12, 5, -3], [10, -14, 5, 3]]
  for (const [x, y, r, lean] of tongues) {
    k.head(tube([[x * 0.6, -4, -1], [x + lean * 0.6, y * 0.6, -1], [x - lean + t, y, -1]], r, 0.7), coat, 1.6)
  }
  k.head([ball(0, 3, 0, 13.6, 13, 11), ball(0, -4, 0, 10, 10, 9)], { ramp: coat, shine: 0.1 }, 4)
  k.head([ball(0, 5.4, 5.4, 9.6, 9, 7), ball(0, -1, 5, 6, 7, 5)], { ramp: core, shine: 0.14 }, 3)
  k.eyePair(k.pick(['bead', 'deep', 'dot']), 4.8, 2.4, 11.6, coat)
  k.mouth(8.6, 3.4, 12.4, 1.6, 0.08, coat[0])
  stand(k, 28, 32)
}

/* An icy ball with its tail streaming back over the shoulder. */
export function comet(k: FaceKit): void {
  const coat = k.coat('comet')
  const tail = k.accent(['frost', 'gold', 'rose', 'sky'])
  const split = k.shape('comet', 2) === 1
  const t = k.twitch * 1.6
  const strands = split ? ([[-9, 24, 4.4, -12], [6, 21, 4, 2]] as const) : ([[-9, 19, 3.6, -5], [-5, 24, 4.4, -7], [0, 21, 4, -4], [5, 16, 3, -2]] as const)
  strands.forEach(([y, long, r, rise], i) => k.head(tube([[2, y, -3], [12, y + rise * 0.4, -5], [6 + long, y + rise - (i === 1 ? t : 0), -8]], r, 0.7), { ramp: tail, mark: (x) => (x > 18 ? darker(tail) : undefined) }, 1))
  k.head([ball(0, 0, 0, 13, 12.6, 12)], { ramp: coat, facet: true, mark: (x, y) => (CRATERS.some(([cx, cy, r]) => Math.hypot(x - cx * 0.8, y - cy * 0.8) < r * 0.8) ? darker(coat) : undefined) })
  k.eyePair(k.pick(['big', 'round', 'owl']), 5.6, -0.8, 10.6, k.pickSkin(IRISES))
  k.stamp([0, 6.6, 12], '.dd. dddd .dd.', { d: SKINS.throat[1] })
  stand(k, 23, 30)
}

/* One great eye. */
export function eye(k: FaceKit): void {
  const coat = k.coat('eye')
  const horns = 1 + k.shape('eye', 3)
  const glow = k.accent(['gold', 'orange', 'sky', 'rose'])
  k.head([ball(0, 0, 0, 13, 13.5, 11.5), ball(0, 7, 0, 11, 7.5, 9)], { ramp: coat, wet: true, mark: (x, y) => (y < -8 && ruled(x, 5) ? darker(coat) : undefined) }, 4)
  k.eyes.push({ kind: 'one', at: [0, -1.6, 11.4], iris: k.pickSkin(IRISES), lid: k.chance(0.3) ? 2 : 0 })
  k.mouth(9.2, 3.6, 9.6, 1.4, 0.08)
  k.head(bothSides((s) => [ball(s * 14, -1, -2, 3.4, 5.6, 2, { roll: s * (0.35 + k.stir(s) * 0.35) })]), coat)
  for (let i = 0; i < horns; i++) {
    const a = (i - (horns - 1) / 2) * 0.55 + 0.1
    const y = -20 - (i % 2) * 2
    k.head(tube([[Math.sin(a) * 9, -12, 0], [Math.sin(a) * 17, y, 0]], 1.1, 0.8), coat, 0.3)
    k.head([ball(Math.sin(a) * 17.4, y - 1, 0, 2.2)], glow, 0.3)
  }
  k.shoulders = { wide: 18, high: 6, neck: 7 }
  k.at = [28, 31]
}
