import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Input } from '../../flight/input'
import type { Lore } from '../../lore/lore'
import { paintMark } from '../../paint/pointer'
import type { Cue, Place, Spot, Talk, Tells } from '../cue'
import { LINE, LINES, MANNERS, TOGETHER, type Key } from '../hints.constants'
import { paintKey, roomOf } from '../keycap'
import { paintBack, paintHint } from '../paintHints'
import { ALSO, DOERS, DRAWN, ECHO, NAY, STRIKE } from './echo.constants'
import { paintRefusal } from './refusal'

type Hand = Pick<Input, 'px' | 'py' | 'heard' | 'down'>

export const covers = (told: Key, key: Key): boolean => told === key || TOGETHER[told]?.includes(key) === true

/* Whether a key does something here. */
export const does = (place: Place, key: Key): boolean => LINES[place].some((k) => covers(k.key, key)) || ALSO[place]?.includes(key) === true

/* Whatever he presses is answered at once: the key lights up in the line above, a click opens a small ring, a key that is only tapped where it must be held is shown being held, and one that does nothing here opens the same ring and shakes itself. */
export class Echo {
  /* The drawn hold, and over what. */
  cue: Cue | null = null
  /* The key that does nothing here. */
  nay: Key | null = null
  private readonly share = new Soft(0, ECHO.fades)
  private key: Key = 'q'
  /* Over which scene, where in it and for what button the hold is drawn. */
  private of: { scene: Tells; place: Place | undefined; code: string } | null = null
  private held = 0
  private shook = 0
  private talk: Talk | undefined
  private readonly glows = new Map<Key, number>()
  private rings: { at: () => Spot; s: number }[] = []
  /* Where he clicked for a landing that cannot be, and seconds since. */
  no: { at: () => Spot; s: number } | null = null

  /* `calm` asks for still pictures: a ring that does not grow, and a refused key that does not shake. */
  constructor(private readonly lore: Pick<Lore, 'times'>, private readonly hand: Hand, private readonly calm = false) {}

  /* The rings that open now: where in the picture, and how far. */
  get marks(): (Spot & { f: number })[] {
    return this.rings.map(({ at, s }) => ({ ...at(), f: this.calm ? ECHO.still : s / ECHO.ring }))
  }

  /* How far to the side the refused key stands just now. */
  get shaken(): number {
    return this.calm || this.nay === null ? 0 : Math.round(Math.sin((this.shook / ECHO.nay) * NAY.turns * Math.PI * 2) * NAY.by)
  }

  /* The keys that are down, or were just now. */
  get lit(): ReadonlySet<Key> {
    return new Set(this.glows.keys())
  }

  /* How much of the picture the drawn hold takes from the other hints. */
  get takes(): number {
    return clamp(this.share.x)
  }

  step(dt: number, scene: Tells): void {
    this.fade(dt)
    this.talk = scene.talk
    for (const { code, up, tap } of this.hand.heard()) {
      const key = DRAWN[code] as Key | undefined
      if (key === undefined) {
        continue
      }
      if (!up) {
        this.press(key, scene)
      } else if (tap) {
        this.explain(scene, code, key)
      }
    }
    const no = scene.refused?.() ?? null
    this.no = no === null ? this.no : { at: () => no, s: 0 }
    this.follow(scene)
    for (const [code, key] of Object.entries(DRAWN)) {
      if (this.hand.down(code) === 1) {
        this.glows.set(key, ECHO.lit)
      }
    }
  }

  private fade(dt: number): void {
    this.held += dt
    this.shook += dt
    this.share.step(this.cue !== null && this.held < ECHO.hold ? 1 : 0, dt)
    if (this.held >= ECHO.hold && this.share.x < 0.03) {
      this.cue = null
    }
    if (this.shook >= ECHO.nay) {
      this.nay = null
    }
    this.no = this.no === null || this.no.s + dt >= ECHO.no ? null : { ...this.no, s: this.no.s + dt }
    this.glows.forEach((s, key) => (s > dt ? this.glows.set(key, s - dt) : this.glows.delete(key)))
    this.rings = this.rings.map((k) => ({ ...k, s: k.s + dt })).filter((k) => k.s < ECHO.ring)
  }

  private press(key: Key, scene: Tells): void {
    this.glows.set(key, ECHO.lit)
    if (key === 'left') {
      const { px: x, py: y } = this.hand
      this.rings.push({ at: scene.pin?.(x, y) ?? (() => ({ x, y })), s: 0 })
      this.no = null
    }
    if (DOERS.has(key) && (key === scene.idle || !does(scene.place ?? 'none', key) || scene.talk?.dull?.(key) === true)) {
      this.nay = key
      this.shook = 0
    }
  }

  private explain(scene: Tells, code: string, key: Key): void {
    const cue = scene.holds?.(code) ?? null
    if (cue !== null && this.lore.times(cue.act) < ECHO.knows) {
      this.cue = cue
      this.key = key
      this.of = { scene, place: scene.place, code }
      this.held = 0
    }
  }

  /* The drawn hold goes with its thing, and is gone with its scene. */
  private follow(scene: Tells): void {
    const { cue, of } = this
    if (cue === null || of === null) {
      return
    }
    const now = of.scene === scene && of.place === scene.place ? (scene.holds?.(of.code) ?? null) : null
    if (now?.act === cue.act) {
      this.cue = now
    } else {
      this.cue = null
      this.share.put(0)
    }
  }

  /* The refused key stands over him or her; where neither is in the picture, under the line of keys. */
  private stands({ w: wide, h: high }: Screen, w: number, h: number): Spot {
    const him = this.talk?.him ?? null
    if (him === null) {
      return { x: LINE.x, y: LINE.y + roomOf('wasd', 'small').h + NAY.under }
    }
    const up = Math.min(him.half, high / 4)
    return { x: Math.round(clamp(him.x - w / 2, NAY.under, wide - w - NAY.under)), y: Math.round(clamp(him.y - up - h - NAY.over, NAY.under, high - h - NAY.under)) }
  }

  paint(s: Screen): void {
    const { cue, key, nay, held, shook } = this
    if (this.no !== null) {
      paintRefusal(s, this.no.at(), this.no.s / ECHO.no)
    }
    if (cue !== null && this.share.x > 0.03) {
      paintHint(s, cue, { key: key === 'e' || key === 'q' || key === 'w' || key === 'space' ? key : key === 'right' ? 'right' : 'left', how: 'hold' }, MANNERS[cue.act].sign, this.takes, held)
    }
    for (const { x, y, f } of this.marks) {
      paintMark(s, x, y, f)
    }
    if (nay !== null) {
      const f = shook / ECHO.nay
      const { w, h } = roomOf(nay, 'small')
      const { x: left, y } = this.stands(s, w, h)
      const a = LINE.a * Math.min(1, (1 - f) * 3)
      paintBack(s, left + w / 2, y + h / 2, w / 2 + LINE.back, h / 2 + LINE.back, a)
      paintKey(s, nay, 'small', { x: left + this.shaken, y, a, down: false })
      const ring = this.calm ? ECHO.still : shook / ECHO.ring
      if (ring < 1) {
        paintMark(s, left + w / 2, y + h / 2, ring, w / 2 + LINE.back)
      }
      const x = left + this.shaken
      s.stroke(x - STRIKE.over, y + h + STRIKE.over, x + w + STRIKE.over, y - STRIKE.over, STRIKE.ink, a)
    }
  }
}
