import type { Input } from '../../flight/input'
import type { Need, Needs, Part } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import type { Lore } from '../../lore/lore'
import { PLACES, SILL } from '../dash.constants'
import { ANSWER, NAMES, ON_HULL, type Picture } from './answer.constants'

export type Told = Need | 'clock'

/* What a gauge says of itself: how it stands, what helps it as far as the pilot has found out, and its name. */
export interface Answer {
  of: Told
  word: string
  pictures: readonly Picture[]
}

/* What helps a need, each with what one must have found out for it: a thing looked at, or an act done. */
const HELPS: Record<Need, readonly { by: Picture; words: readonly string[]; act?: string }[]> = {
  air: [{ by: 'drop', words: ['water'], act: 'scoop' }, { by: 'leaf', words: ['life'] }],
  fuel: [{ by: 'sun', words: ['helium'] }, { by: 'bands', words: ['hydrogen'] }],
  hull: [{ by: 'plate', words: ['iron'], act: 'weld' }],
}
const WORSE: Record<Part, Picture> = { engine: 'sputter', fins: 'bend', window: 'leak', legs: 'lean' }
const NEEDS: readonly Need[] = ['air', 'fuel', 'hull']

export const helpsOf = (lore: Lore, need: Need): Picture[] => HELPS[need].filter(({ words, act }) => words.some((k) => lore.knows(k)) || (act !== undefined && lore.times(act) > 0)).map((k) => k.by)

/* Whether it needs what would help it. */
export const wantsOf = (n: Needs, need: Need): boolean => (need === 'hull' ? PARTS.some((k) => n.hurt(k)) : n[need] < ANSWER.low)

/* The part of the little ship nearest to a place of its window, of those that are hurt. */
function partAt(n: Needs, dx: number, dy: number): Part | null {
  let best = Infinity
  let out: Part | null = null
  for (const k of PARTS) {
    const [x, y] = ON_HULL[k]
    const d = Math.hypot(dx - (k === 'fins' ? x * n.side : x), dy - y)
    if (n.hurt(k) && d < best) {
      best = d
      out = k
    }
  }
  return out
}

/* The gauges tell what they are when they are pointed at, and the first time one of them runs low; what helps they tell only once it was found out. */
export class Answers {
  over: Told | null = null
  part: Part | null = null
  /* What it speaks of by itself, and for how much longer. */
  private told: Need | null = null
  private left = 0
  private quiet: number = ANSWER.waits

  constructor(private readonly needs: Needs, private readonly lore: Lore) {}

  get of(): Told | null {
    return this.over ?? this.told
  }

  /* The one that calls by itself stirs a little. */
  get calls(): Need | null {
    return this.over === null ? this.told : null
  }

  /* `w`, `h`: the picture she is seen in. */
  step(dt: number, input: Pick<Input, 'mx' | 'my' | 'seen'>, w: number, h: number): void {
    const x = input.mx - Math.round(w / 2)
    const y = input.my - (h - SILL.high + SILL.row)
    this.over = input.seen ? ((Object.keys(PLACES) as Told[]).find((k) => Math.hypot(x - PLACES[k], y) < SILL.r + 2) ?? null) : null
    this.part = this.over === 'hull' ? partAt(this.needs, x - PLACES.hull, y) : null
    this.left -= dt
    this.quiet -= dt
    if (this.left <= 0) {
      this.told = null
      if (this.quiet <= 0) {
        this.speak()
      }
    }
  }

  /* Each is said once: that it is low, and later what helps. */
  private speak(): void {
    const { needs, lore } = this
    for (const need of NEEDS) {
      const says = `${need}/${helpsOf(lore, need).length === 0 ? 'low' : 'helps'}`
      if (wantsOf(needs, need) && lore.times(says) === 0) {
        lore.did(says)
        this.told = need
        this.left = ANSWER.speaks
        this.quiet = ANSWER.speaks + ANSWER.waits
        return
      }
    }
  }

  get answer(): Answer | null {
    const { of, needs, lore } = this
    if (of === null) {
      return null
    }
    if (of === 'clock') {
      const near = needs.pace < ANSWER.near
      return { of, word: near ? NAMES.slow : NAMES.time, pictures: near ? ['globe'] : [] }
    }
    const helps = helpsOf(lore, of)
    const wants = wantsOf(needs, of)
    const from: Picture[] = !wants && needs[of === 'hull' ? 'air' : of] > 0.95 && of !== 'hull' ? [] : ['from', ...(helps.length === 0 ? (['ask'] as const) : helps)]
    if (of === 'hull') {
      const part = this.part ?? PARTS.find((k) => needs.hurt(k))
      return part === undefined ? { of, word: NAMES.hull, pictures: ['well'] } : { of, word: NAMES[part], pictures: [WORSE[part], ...from] }
    }
    return { of, word: NAMES[of], pictures: [of === 'fuel' ? 'flask' : wants ? 'wilted' : 'green', ...from] }
  }
}
