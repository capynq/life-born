import type { Puppet } from '../../land/near/figure/puppet'
import type { BeastBody } from './beastBody'
import type { OnHead } from './head'
import type { Kind } from './kind'

type Way = readonly (readonly [number, number, number])[]

/* Horns by the places they go through, from the head's middle in its own radius: out, up, ahead. */
const WAYS: Readonly<Record<'prongs' | 'wide' | 'curl' | 'tusks' | 'feelers', Way>> = {
  prongs: [[0.4, 0.8, 0.1], [0.55, 1.75, -0.25], [0.6, 2.7, -0.95]],
  wide: [[0.6, 0.6, 0], [1.6, 0.75, 0.1], [2.2, 1.3, 0.35], [2.3, 2.1, 0.5]],
  curl: [[0.5, 0.8, 0], [0.95, 1.15, -0.6], [1.25, 0.7, -1.2], [1.4, -0.05, -1], [1.5, -0.3, -0.35], [1.6, 0, 0.1]],
  tusks: [[0.5, -0.35, 1.1], [0.72, -0.1, 1.6], [0.72, 0.5, 1.75]],
  feelers: [[0.35, 0.7, 0.4], [0.7, 1.9, 0.9], [1.1, 2.5, 1.9]],
}
const THICK = { prongs: [0.3, 0.1], wide: [0.4, 0.12], curl: [0.46, 0.14], tusks: [0.22, 0.08], feelers: [0.14, 0.12] } as const

export function hornsOn(k: Puppet, b: BeastBody, { horn, stuffs, built: { snout } }: Kind, on: OnHead, r: number, young: boolean): void {
  const much = young ? 0.4 : 1
  const along = (way: Way, side: number, a: number, z: number): void => {
    const [x0, y0, z0] = way[0]
    const place = ([x, y, f]: Way[number]): ReturnType<OnHead> => on(side * (x0 + (x - x0) * much) * r, (y0 + (y - y0) * much) * r, (z0 + (f - z0) * much) * r)
    for (let i = 1; i < way.length; i++) {
      const thick = (q: number): number => (a + (z - a) * (q / (way.length - 1))) * r
      b.limb(k, place(way[i - 1]), place(way[i]), thick(i - 1), thick(i), stuffs.horn)
    }
  }
  if (horn === 'none' || (young && horn === 'tusks')) {
    return
  }
  if (horn === 'crest') {
    for (const [i, tall] of [[0.5, 0.9], [0, 1.35], [-0.5, 1.2], [-0.95, 0.8]]) {
      b.limb(k, on(0, r * 0.7, i * r), on(0, r * (0.8 + tall * much), (i - 0.45) * r), 0.3 * r, 0.16 * r, stuffs.mark)
    }
  } else if (horn === 'sail') {
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.42
      const far = r * (1.15 + (0.95 - Math.abs(i) * 0.06) * much)
      b.limb(k, on(Math.sin(a) * r * 0.4, r * (0.2 + Math.cos(a) * 0.3), -r * 0.35), on(Math.sin(a) * far, r * 0.2 + Math.cos(a) * far, -r * 0.8), r * 0.4, r * 0.34, stuffs.mark, (_x, _u, _d, _at, along) => (along > 0.82 ? stuffs.horn : null))
    }
  } else if (horn === 'nose') {
    b.limb(k, on(0, r * 0.1, r * 0.35 + snout), on(0, r * (0.2 + 1.5 * much), r * 0.65 + snout), 0.36 * r, 0.1 * r, stuffs.horn)
    b.limb(k, on(0, r * 0.6, r * 0.4), on(0, r * (0.6 + 0.8 * much), r * 0.6), 0.3 * r, 0.1 * r, stuffs.horn)
  } else if (horn === 'branch') {
    for (const side of [1, -1]) {
      along([[0.35, 0.8, 0], [0.9, 1.7, -0.5], [1.35, 2.6, -0.5], [1.3, 3.5, 0.1]], side, 0.2, 0.09)
      along([[0.62, 1.25, -0.25], [0.85, 1.9, 0.5]], side, 0.16, 0.08)
      along([[1.15, 2.2, -0.5], [1.9, 2.95, -0.8]], side, 0.15, 0.07)
    }
  } else {
    for (const side of [1, -1]) {
      along(WAYS[horn], side, THICK[horn][0], THICK[horn][1])
      if (horn === 'feelers') {
        const [x, y, z] = WAYS.feelers[2]
        k.ball(on(side * (0.35 + (x - 0.35) * much) * r, (0.7 + (y - 0.7) * much) * r, (0.4 + (z - 0.4) * much) * r), 0.3 * r * b.much, 1, stuffs.mark)
      }
    }
  }
}
