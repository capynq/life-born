import type { Need, Needs } from '../../flight/needs'
import { rigPrepsOf } from '../../globes/rigPreps'
import type { Finds } from '../../hands/finds'
import { tellOf } from '../../scan/space/tells'
import type { StorySystem, World } from '../../system/storySystem'
import type { FarLight } from '../../view/farLights'
import type { Lens } from '../../view/lens'
import type { Picture } from './answer.constants'
import { wantsOf } from './answers'

export interface Mark {
  x: number
  y: number
  picture: Picture
}

const BY_WORD: Record<string, Picture> = { water: 'drop', life: 'leaf', iron: 'plate', hydrogen: 'bands' }

/* What she has read from space that can help with something she lacks, or with the gauge that is pointed at. */
export class Marks {
  constructor(private readonly system: StorySystem, private readonly needs: Needs, private readonly finds: Finds) {}

  private helps(w: World, asked: Need | null): Picture | null {
    const { system, needs, finds } = this
    if (!finds.scanned(system.facts.planets[w.planet].slot, w.moon)) {
      return null
    }
    const { use, word } = tellOf(w, rigPrepsOf(system)[w.id].prep)
    return use === undefined || (use !== asked && !wantsOf(needs, use)) ? null : (BY_WORD[word] ?? null)
  }

  private sun(asked: Need | null): Picture | null {
    return this.finds.scanned(null, -1) && (asked === 'fuel' || wantsOf(this.needs, 'fuel')) ? 'sun' : null
  }

  /* The nearest of them, or the planet of the nearest moon. */
  wanted(x: number, y: number): World | null {
    const far = (w: World): number => Math.hypot(w.x - x, w.y - y)
    const w = this.system.worlds.filter((k) => this.helps(k, null) !== null).sort((a, b) => far(a) - far(b)).at(0)
    return w === undefined ? null : (w.parent ?? w)
  }

  /* Over the world itself, or beside its light at the edge of the picture; a moon's stands by its planet's. */
  all(lens: Lens, far: readonly FarLight[], asked: Need | null): Mark[] {
    const out: Mark[] = []
    for (const w of [null, ...this.system.worlds]) {
      const picture = w === null ? this.sun(asked) : this.helps(w, asked)
      if (picture === null) {
        continue
      }
      const light = far.find((k) => k.shown && k.world === (w?.parent ?? w))
      const x = light?.x ?? lens.x(w?.x ?? 0)
      const y = light?.y ?? lens.y(w?.y ?? 0) - (w?.r ?? this.system.sunR) * lens.z
      if (!out.some((k) => Math.abs(k.x - x) < 12 && Math.abs(k.y - y) < 12)) {
        out.push({ x, y, picture })
      }
    }
    return out
  }
}
