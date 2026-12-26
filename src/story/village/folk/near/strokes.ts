import { blowOf } from '../../roles/paintRole'
import { NO, STROKE } from '../folk.constants'
import type { Person } from '../person'

/* How far one is bent over what he does, 0 to 1, and how far his arms are up. A stroke is a slow lift and a quick fall, and after some strokes one stops for breath. */
export function strokeOf({ does, since, id }: Pick<Person, 'does' | 'since' | 'id'>): { bend: number; up: number } {
  if (does === 'draw' || does === 'lay' || does === 'plant') {
    return { bend: 1, up: 0 }
  }
  if (does === 'strike') {
    const up = blowOf({ since })
    return { bend: up > 0 ? 0.1 : 0.4, up }
  }
  if (does !== 'hoe' && does !== 'chop') {
    return { bend: 0, up: 0 }
  }
  const beat = STROKE.beat + ((id * 13) % 7) * STROKE.more
  const strokes = STROKE.strokes + (id % 3)
  const k = since / beat
  if (Math.floor(k) % (strokes + 1) === strokes) {
    return { bend: 0, up: 0 }
  }
  const f = k % 1
  return f < STROKE.up ? { bend: 0.5 - f * 0.8, up: f / STROKE.up } : f < STROKE.falls ? { bend: 0.6, up: 0.4 } : { bend: does === 'chop' ? 0.5 : 1, up: 0 }
}

/* Which way the head is turned of one who says no: -1 left, 1 right. */
export function shakeOf({ refuses }: Pick<Person, 'refuses'>): number {
  const t = NO.lasts - refuses - NO.looks
  const sway = refuses <= 0 || t < 0 ? 0 : Math.sin(t * NO.sways * Math.PI * 2)
  return Math.abs(sway) < NO.turned ? 0 : Math.sign(sway)
}
