import { REVEAL_FRAMES, type StarKind } from './closeStar.constants'
import { SmallSkin, TALL, type SkinSheet } from './smallSkin'
import { SMALL_LINES } from './touching.constants'

/* A star's look as far as its skin goes. */
export interface TouchLook {
  kind: StarKind
  /* A's and B's own seeds; both wear spots as thickly. */
  seeds: readonly [number, number]
  spots: number
}

export interface TouchCoat {
  kind: StarKind
  skins: readonly [SkinSheet, SkinSheet]
}

interface Coat extends TouchCoat {
  skins: readonly [SmallSkin, SmallSkin]
}

const keyOf = ({ kind, spots }: TouchLook): string => `${kind}|${spots}`
const isWhole = ({ skins }: Coat): boolean => skins[0].whole && skins[1].whole

/* The skins of one touching pair. The first come in over the two stars once they are made; when its kind changes, as it swells into a giant, the new coat comes in over the old one. */
export class TouchCoats {
  private key = ''
  now: Coat | null = null
  next: Coat | null = null
  private over = 0
  private come = 0

  get share(): number {
    return this.over / REVEAL_FRAMES
  }

  /* How far the first coat has come in: none of it before it is whole. */
  get shown(): number {
    return this.come / REVEAL_FRAMES
  }

  /* One slice a drawn frame. */
  step(look: TouchLook): void {
    const owed = this.owedFor(look)
    if (!isWhole(owed)) {
      owed.skins.forEach((skin) => skin.bake(SMALL_LINES))
    } else if (this.next !== null) {
      this.over++
      if (this.over >= REVEAL_FRAMES) {
        this.take(this.next)
      }
    } else {
      this.come = Math.min(REVEAL_FRAMES, this.come + 1)
    }
  }

  /* It wears this look, whole. */
  wears(look: TouchLook): boolean {
    return this.key === keyOf(look) && this.next === null && this.now !== null && isWhole(this.now)
  }

  /* For a picture that stands: a slice of `lines` lines, and whether the skins are made, which then take the place of any it had. */
  make(look: TouchLook, lines: number = TALL): boolean {
    const owed = this.owedFor(look)
    if (!isWhole(owed)) {
      owed.skins.forEach((skin) => skin.bake(lines))
    }
    if (!isWhole(owed)) {
      return false
    }
    this.take(owed)
    return true
  }

  /* The coat in this look: the one worn, or the one on its way. */
  private owedFor(look: TouchLook): Coat {
    const key = keyOf(look)
    const held = this.next ?? this.now
    if (key === this.key && held !== null) {
      return held
    }
    this.key = key
    this.over = 0
    const coat: Coat = { kind: look.kind, skins: [new SmallSkin(look.kind, look.seeds[0], look.spots), new SmallSkin(look.kind, look.seeds[1], look.spots)] }
    if (this.now === null || !isWhole(this.now)) {
      this.take(coat)
    } else {
      this.next = coat
    }
    return coat
  }

  private take(coat: Coat): void {
    this.now = coat
    this.next = null
    this.over = 0
  }
}
