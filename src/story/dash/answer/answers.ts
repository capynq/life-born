import type { Input } from '../../flight/input'
import type { Need, Needs, Part } from '../../flight/needs'
import { PARTS } from '../../flight/ship.constants'
import type { Load } from '../../hands/things/load'
import type { Lore } from '../../lore/lore'
import { ORIGIN } from '../brokenPane.constants'
import { PLACES, SILL } from '../dash.constants'
import { ANSWER, NAMES, ON_HULL, type Picture } from './answer.constants'
import { Resting } from './resting'
import { fills, urgesOf } from './urge'

export type Told = Need | 'clock'

/* What a gauge says of itself: how it stands, what helps it as far as the pilot has found out, and its name. */
export interface Answer {
  of: Told
  word: string
  pictures: readonly Picture[]
  /* The part of her it is about. */
  part?: Part
}

/* What is asked about: a gauge, and of her hull one part. */
export interface Asked {
  of: Told
  part: Part | null
  /* A plate lies set on the part: it is the welding that helps. */
  weld?: boolean
}

/* What helps a need, each with what one must have found out for it: a thing looked at, or an act done. */
const HELPS: Record<Need, readonly { by: Picture; words: readonly string[]; act?: string }[]> = {
  air: [{ by: 'drop', words: ['water'], act: 'scoop' }, { by: 'leaf', words: ['life'] }],
  fuel: [{ by: 'sun', words: ['helium'] }, { by: 'bands', words: ['hydrogen'] }],
  hull: [{ by: 'plate', words: ['iron'], act: 'weld' }],
}
const WORSE: Record<Part, Picture> = { engine: 'sputter', fins: 'bend', window: 'leak', legs: 'lean' }
const NEEDS: readonly Need[] = ['air', 'fuel', 'hull']

/* What he has found out to help it; before that the plainest of all that does. */
export function helpsOf(lore: Lore, need: Need): Picture[] {
  const known = HELPS[need].filter(({ words, act }) => words.some((k) => lore.knows(k)) || (act !== undefined && lore.times(act) > 0))
  return (known.length === 0 ? HELPS[need].slice(0, 1) : known).map((k) => k.by)
}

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

/* What a gauge says, or a part of her that is hurt: how it is, and the thing itself that helps. */
export function answerOf(needs: Needs, lore: Lore, of: Told, asked: Part | null, weld = false): Answer {
  if (of === 'clock') {
    const near = needs.pace < ANSWER.near
    return { of, word: near ? NAMES.slow : NAMES.time, pictures: near ? ['globe'] : [] }
  }
  const helps: Picture[] = weld ? ['weld'] : helpsOf(lore, of)
  const wants = wantsOf(needs, of)
  const from: Picture[] = !wants && needs[of === 'hull' ? 'air' : of] > 0.95 && of !== 'hull' ? [] : ['from', ...helps]
  if (of === 'hull') {
    const part = asked ?? PARTS.find((k) => needs.hurt(k))
    return part === undefined ? { of, word: NAMES.hull, pictures: ['well'] } : { of, word: NAMES[part], pictures: [WORSE[part], ...from], part }
  }
  return { of, word: NAMES[of], pictures: [of === 'fuel' ? 'flask' : wants ? 'wilted' : 'green', ...from] }
}

/* All one can ask her about, one after the other: her gauges, and each part that is hurt; not what he `bears` the help for. */
const asksOf = (n: Needs, bears: Load | null): Asked[] => {
  const hurt = PARTS.filter((k) => n.hurt(k))
  return [{ of: 'fuel' as const, part: null }, ...(hurt.length === 0 ? [null] : hurt).map((part) => ({ of: 'hull' as const, part })), { of: 'air' as const, part: null }, { of: 'clock' as const, part: null }].filter(({ of }) => of === 'clock' || !(wantsOf(n, of) && fills(bears, of)))
}

/* The next to ask about after `now`; after the last there is none. */
export function nextOf(n: Needs, now: Asked | null, bears: Load | null = null): Asked | null {
  const all = asksOf(n, bears)
  const at = now === null ? -1 : all.findIndex((k) => k.of === now.of && k.part === now.part)
  return all.at(at + 1) ?? null
}

type Pointer = Pick<Input, 'mx' | 'my' | 'seen'>

/* Where the pointer is on her sill, from the middle of the picture and of the row of gauges. */
const onSill = ({ mx, my }: Pointer, w: number, h: number): { x: number; y: number } => ({ x: mx - Math.round(w / 2), y: my - (h - SILL.high + SILL.row) })

/* The gauge the pointer is on. */
export function gaugeAt(input: Pointer, w: number, h: number): Told | null {
  const { x, y } = onSill(input, w, h)
  return input.seen ? ((Object.keys(PLACES) as Told[]).find((k) => Math.hypot(x - PLACES[k], y) < SILL.r + 2) ?? null) : null
}

/* Whether the pointer is where a stone broke her window. */
const onCrack = ({ mx, my, seen }: Pointer, w: number, h: number, needs: Needs): boolean => seen && needs.hurt('window') && Math.hypot(mx - w * ORIGIN.x, my - h * ORIGIN.y) < h * ANSWER.crack

/* The gauges tell what they are when they are pointed at, and the first time one of them runs low. */
export class Answers {
  over: Told | null = null
  part: Part | null = null
  /* What it speaks of by itself, and for how much longer. */
  private told: Need | null = null
  private left = 0
  private quiet: number = ANSWER.waits
  /* A tip stands before him, or he looks about with her light: it says nothing by itself. */
  hushed = false
  /* Asked by the keys, and for how much longer. */
  private asked: Asked | null = null
  private stays = 0
  private readonly resting = new Resting()
  /* How long the pointer has been on the broken glass. */
  private broken = 0

  constructor(private readonly needs: Needs, private readonly lore: Lore) {}

  get of(): Told | null {
    return this.over ?? this.told
  }

  /* The keys go from one gauge to the next, whatever the pointer rests on. */
  next(input: Pointer): void {
    this.resting.hold(input)
    this.asked = nextOf(this.needs, this.asked)
    this.stays = ANSWER.asked
  }

  /* The keys ask for nothing any more. */
  hush(): void {
    this.asked = null
  }

  /* Nothing is asked and nothing told: another scene is before him. */
  rest(): void {
    this.asked = this.over = this.told = this.part = null
    this.left = 0
  }

  /* The one that calls by itself stirs a little. */
  get calls(): Need | null {
    return this.over === null ? this.told : null
  }

  /* `w`, `h`: the picture she is seen in. */
  step(dt: number, input: Pointer, w: number, h: number): void {
    this.stays -= dt
    const rests = this.resting.rests(input)
    this.broken = !rests && onCrack(input, w, h, this.needs) ? this.broken + dt : 0
    const glass = this.broken > ANSWER.still
    const at = rests ? null : glass ? 'hull' : gaugeAt(input, w, h)
    const { x, y } = onSill(input, w, h)
    this.asked = at !== null || this.stays <= 0 ? null : this.asked
    this.over = at ?? this.asked?.of ?? null
    this.part = glass ? 'window' : at === 'hull' ? partAt(this.needs, x - PLACES.hull, y) : (this.asked?.part ?? null)
    this.left -= dt
    this.quiet -= dt
    if (this.left <= 0) {
      this.told = null
      if (this.quiet <= 0 && !this.hushed) {
        this.speak()
      }
    }
  }

  /* Each is said once. */
  private speak(): void {
    const { needs, lore } = this
    for (const need of NEEDS) {
      const says = `${need}/low`
      if (urgesOf(needs, lore, need) && lore.times(says) === 0) {
        lore.did(says)
        this.told = need
        this.left = ANSWER.speaks
        this.quiet = ANSWER.speaks + ANSWER.rests
        return
      }
    }
  }

  get answer(): Answer | null {
    const { of, needs, lore } = this
    return of === null ? null : answerOf(needs, lore, of, this.part)
  }
}
