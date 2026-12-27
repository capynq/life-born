import type { Need, Needs } from '../../flight/needs'
import { rigPrepsOf } from '../../globes/rigPreps'
import type { Finds } from '../../hands/finds'
import type { Tell } from '../../scan/space/space.constants'
import { tellOf } from '../../scan/space/tells'
import type { StorySystem, World } from '../../system/storySystem'
import { FAR_INK } from '../../paint/space'
import type { FarLights } from '../../view/farLights'
import type { Lens } from '../../view/lens'
import type { Picture } from './answer.constants'
import { wantsOf } from './answers'
import type { Seen } from './guide'

export interface Mark {
  x: number
  y: number
  /* How large the world itself is in the picture; 0 for a light at its edge. */
  r: number
  need: Need
  picture: Picture
}

const BY_WORD: Record<string, Picture> = { water: 'drop', life: 'leaf', iron: 'plate', hydrogen: 'bands' }

/* What she has read from space that can help with something she lacks, or with the gauge that is pointed at. */
export class Marks {
  /* What each world has to tell, by its number: it stays so for as long as these facts of theirs do. */
  private tells: { facts: StorySystem['facts']; of: Tell[] } | null = null

  constructor(private readonly system: StorySystem, private readonly needs: Needs, private readonly finds: Finds) {}

  private tell(w: World): Tell {
    const { system } = this
    if (this.tells?.facts !== system.facts) {
      const preps = rigPrepsOf(system)
      this.tells = { facts: system.facts, of: system.worlds.map((k) => tellOf(k, preps[k.id].prep)) }
    }
    return this.tells.of[system.worlds.indexOf(w)]
  }

  /* What was read of a world that is of use. */
  private read(w: World): { need: Need; picture: Picture } | null {
    const { system, finds } = this
    if (!finds.scanned(system.facts.planets[w.planet].slot, w.moon)) {
      return null
    }
    const { use, word } = this.tell(w)
    const picture = BY_WORD[word]
    return use === undefined || picture === undefined ? null : { need: use, picture }
  }

  private helps(w: World, asked: Need | null): { need: Need; picture: Picture } | null {
    const got = this.read(w)
    return got === null || (got.need !== asked && !wantsOf(this.needs, got.need)) ? null : got
  }

  /* The nearest world here that was read to have it. */
  where(by: Picture, { x, y }: { x: number; y: number }): Seen | null {
    let best = Infinity
    let out: World | null = null
    for (const w of this.system.worlds) {
      const d = Math.hypot(w.x - x, w.y - y)
      if (d < best && this.read(w)?.picture === by) {
        best = d
        out = w
      }
    }
    return out === null ? null : { c: FAR_INK[out.cls], bands: out.gas > 0 }
  }

  reads(need: Need, w: World): boolean {
    return this.read(w)?.need === need
  }

  /* The nearest world here that was read to help with a need. */
  nearest(need: Need, { x, y }: { x: number; y: number }): World | null {
    const far = (w: World): number => Math.hypot(w.x - x, w.y - y)
    return this.system.worlds.filter((w) => this.reads(need, w)).reduce<World | null>((k, w) => (k === null || far(w) < far(k) ? w : k), null)
  }

  private sun(asked: Need | null): { need: Need; picture: Picture } | null {
    return this.finds.scanned(null, -1) && (asked === 'fuel' || wantsOf(this.needs, 'fuel')) ? { need: 'fuel', picture: 'sun' } : null
  }

  /* The nearest of them, or the planet of the nearest moon. */
  wanted(x: number, y: number): World | null {
    const far = (w: World): number => Math.hypot(w.x - x, w.y - y)
    const w = this.system.worlds.filter((k) => this.helps(k, null) !== null).sort((a, b) => far(a) - far(b)).at(0)
    return w === undefined ? null : (w.parent ?? w)
  }

  /* Over the world itself, or beside its light at the edge of the picture, which may be its planet's. */
  all(lens: Lens, far: FarLights, asked: Need | null): Mark[] {
    const out: Mark[] = []
    for (const w of [null, ...this.system.worlds]) {
      const helps = w === null ? this.sun(asked) : this.helps(w, asked)
      if (helps === null) {
        continue
      }
      const light = far.of(w)
      const x = light?.x ?? (w === null ? lens.x(0) : lens.wx(w))
      const y = light?.y ?? (w === null ? lens.y(0) - this.system.sunR * lens.sun * lens.z : lens.wy(w) - lens.wr(w))
      if (!out.some((k) => Math.abs(k.x - x) < 12 && Math.abs(k.y - y) < 12)) {
        out.push({ x, y, r: light === null ? (w?.r ?? this.system.sunR) * lens.z : 0, ...helps })
      }
    }
    return out
  }
}
