import { clamp } from '../../base/math'
import { ground } from '../../hints/film/cast'
import { hero } from '../../hints/film/figures'
import type { Film } from '../../hints/film/films'
import { paintLyingSuit } from '../look/lying'
import { canopy, river } from '../look/scenes'
import { OVER_IT } from './hints.constants'

/* A tap and he leaps; in the air the key once more and held, and he sails over the water. */
export const SAILS: Film = { lasts: 4, before: [0.1, 0.16], down: [0.36, 0.84], still: [0.3, 0.6], play: (k) => {
  const { x, on, y, high, from, to } = OVER_IT
  const way = clamp((k.f - 0.13) / 0.71)
  const air = way > 0 && way < 1
  const up = k.f < 0.32 ? Math.sin(clamp((k.f - 0.13) / 0.19) * Math.PI / 2) : 1 - clamp((k.f - 0.36) / 0.48)
  const [i, j] = [x + (on - x) * way, y - (air ? up * high : 0)]
  const open = k.at(0.37, 0.44) * (1 - k.at(0.83, 0.88))
  ground(k)
  river(k, from, to)
  k.s.oval(Math.round(i), y, 5, 1.6, 0.5, [16, 20, 30], air ? 0.55 : 0)
  hero(k, i, j, { springs: true, lift: air ? (k.f < 0.32 ? 70 : -1) : undefined, bent: k.in(0.1, 0.13) || k.in(0.84, 0.9), arms: open > 0.4 })
  if (open > 0.05) {
    canopy(k, i, j, open)
  }
  k.hand(i, j - 9)
} }

/* The key is held, and the face is off him and lies there. */
export const UNMASKED: Film = { lasts: 2.8, down: [0.2, 0.62], still: [0.1, 0.8], play: (k) => {
  const off = k.f >= 0.62
  ground(k)
  if (off) {
    paintLyingSuit(k.s, 'mask', 0, 41, 33, k.t, 1)
  }
  hero(k, 24, 35, { face: 'front', mask: !off })
  k.hand(24, 24)
} }
