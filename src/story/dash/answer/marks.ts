import type { Need, Needs } from '../../flight/needs'
import { rigPrepsOf } from '../../globes/rigPreps'
import type { Finds } from '../../hands/finds'
import { tellOf } from '../../scan/space/tells'
import type { StorySystem, World } from '../../system/storySystem'
import type { FarLights } from '../../view/farLights'
import type { Lens } from '../../view/lens'
import type { Picture } from './answer.constants'
import { wantsOf } from './answers'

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
  constructor(private readonly system: StorySystem, private readonly needs: Needs, private readonly finds: Finds) {}

  private helps(w: World, asked: Need | null): { need: Need; picture: Picture } | null {
    const { system, needs, finds } = this
    if (!finds.scanned(system.facts.planets[w.planet].slot, w.moon)) {
      return null
    }
    const { use, word } = tellOf(w, rigPrepsOf(system)[w.id].prep)
    const picture = BY_WORD[word]
    return use === undefined || picture === undefined || (use !== asked && !wantsOf(needs, use)) ? null : { need: use, picture }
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
