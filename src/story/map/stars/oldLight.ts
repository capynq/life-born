import { hash } from '../../base/math'
import { OLD } from '../map.constants'
import { noMarks, type StarNote } from './chart'

/* A star as it is now, as far as an old chart had it. */
export interface Charted {
  id: number
  /* Its age in years. */
  age: number
  /* Its worlds from the innermost out, true for one of gas. */
  worlds: boolean[]
  water: boolean
}

/* How long ago whoever drew it saw the last light. */
export const chartAge = (year: number, seed: number): number => Math.round(year * (OLD.least + (OLD.most - OLD.least) * hash(seed, 71)))

/* What a chart of that age tells, the nearest stars first: none that burn only since then, and of some a world that is lost by now. The first of them with water was home to those who drew it. */
export function oldLight(near: readonly Charted[], year: number, seed: number): StarNote[] {
  const age = chartAge(year, seed)
  const drawn = near.filter((k) => k.age > age).slice(0, OLD.stars)
  const home = drawn.find((k) => k.water)
  return drawn.map((k) => {
    const lost = hash(k.id, seed + 72) < OLD.lost
    const at = Math.floor(hash(k.id, 73) * (k.worlds.length + 1))
    const worlds = lost ? [...k.worlds.slice(0, at), hash(k.id, 74) < 0.3, ...k.worlds.slice(at)] : [...k.worlds]
    return { id: k.id, year: year - age, worlds, marks: { ...noMarks(), water: k.water, people: k === home } }
  })
}
