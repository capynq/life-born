import { BAKE_SAMPLES, JOB_KEPT_FRAMES, PAINT_PX, POINTS_IN_PX, SPRITE_FIRST, SPRITE_ROOM, TIDE, TIDE_ROOM } from './galaxyForm.constants'
import { SpriteJob, spriteSizeFor, TideJob, type GalaxySprite, type TideSprite } from './galaxySprite'
import type { GalaxySpec } from './galaxyShape'
import { SpriteShelf } from './galaxyShelf'

/* The sprites of the galaxies the page shows, on the map, on the card and in the finder: made in slices of BAKE_SAMPLES a frame, the first asked for first, and kept until their room is full. While a size is being made the nearest one there is stands in; a galaxy seen for the first time gets a tiny one at once. */
export class GalaxyBaker {
  private readonly sizes = new Map<string, Set<number>>()
  private readonly tideSizes = new Map<string, Set<number>>()
  private readonly galaxies = new SpriteShelf<GalaxySprite>(SPRITE_ROOM, (key, s) => forget(this.sizes, key, s.n))
  private readonly tides = new SpriteShelf<TideSprite>(TIDE_ROOM, (key, s) => forget(this.tideSizes, key, s.n))
  private readonly jobs = new Map<string, { job: SpriteJob | TideJob; asked: number; keep: () => void }>()
  private frame = 0

  get waiting(): number {
    return this.jobs.size
  }

  galaxy(spec: GalaxySpec, R: number): GalaxySprite {
    const n = spriteSizeFor(Math.min(R, PAINT_PX[1] / 2))
    const key = `${spec.key}|${n}`
    const hit = this.galaxies.get(key)
    if (hit !== undefined) {
      return hit
    }
    this.ask(key, () => {
      const job = new SpriteJob(spec, n, 2 * R > POINTS_IN_PX[0] / 2)
      return { job, keep: () => keep(this.galaxies, this.sizes, spec.key, job.sprite) }
    })
    return nearest(this.galaxies, this.sizes, spec.key, n) ?? this.first(spec)
  }

  /* Whether a galaxy's sprite for a size has been made. */
  ready(spec: GalaxySpec, R: number): boolean {
    return this.galaxies.has(`${spec.key}|${spriteSizeFor(Math.min(R, PAINT_PX[1] / 2))}`)
  }

  /* A sprite that carries points: the one given, or the nearest there is while it is being made. */
  pointed(spec: GalaxySpec, sprite: GalaxySprite): GalaxySprite {
    return sprite.points.count > 0 ? sprite : (nearest(this.galaxies, this.sizes, spec.key, sprite.n, (s) => s.points.count > 0) ?? sprite)
  }

  tide(seed: number, hand: number, R: number): TideSprite | null {
    const n = spriteSizeFor(Math.min(R, PAINT_PX[1] / 2), TIDE.reach)
    const tail = `${seed}|${hand}`
    const key = `${tail}|${n}`
    const hit = this.tides.get(key)
    if (hit !== undefined) {
      return hit
    }
    this.ask(`t${key}`, () => {
      const job = new TideJob(seed, hand, n)
      return { job, keep: () => keep(this.tides, this.tideSizes, tail, job.sprite) }
    })
    return nearest(this.tides, this.tideSizes, tail, n) ?? null
  }

  private ask(key: string, make: () => { job: SpriteJob | TideJob; keep: () => void }): void {
    const known = this.jobs.get(key)
    if (known === undefined) {
      this.jobs.set(key, { ...make(), asked: this.frame })
    } else {
      known.asked = this.frame
    }
  }

  /* One frame's share of the work, for the sizes asked for since the last. Returns the samples made. */
  pump(samples = BAKE_SAMPLES): number {
    let spent = 0
    for (const [key, { job, keep: put, asked }] of this.jobs) {
      if (asked < this.frame) {
        if (asked < this.frame - JOB_KEPT_FRAMES) {
          this.jobs.delete(key)
        }
        continue
      }
      if (spent >= samples) {
        continue
      }
      spent += job.step(samples - spent)
      if (job.done) {
        this.jobs.delete(key)
        put()
      }
    }
    this.frame++
    return spent
  }

  private first(spec: GalaxySpec): GalaxySprite {
    const job = new SpriteJob(spec, SPRITE_FIRST, false)
    job.step(Number.POSITIVE_INFINITY)
    keep(this.galaxies, this.sizes, spec.key, job.sprite)
    return job.sprite
  }
}

type Sizes = Map<string, Set<number>>

function keep<T extends { n: number }>(shelf: SpriteShelf<T>, sizes: Sizes, name: string, sprite: T): void {
  shelf.put(`${name}|${sprite.n}`, sprite)
  const known = sizes.get(name) ?? new Set<number>()
  known.add(sprite.n)
  sizes.set(name, known)
}

function forget(sizes: Sizes, key: string, n: number): void {
  const name = key.slice(0, key.lastIndexOf('|'))
  const left = sizes.get(name)
  left?.delete(n)
  if (left?.size === 0) {
    sizes.delete(name)
  }
}

/* The sprite of a name whose size is nearest to the one wanted, of those that will do. */
function nearest<T extends { n: number }>(shelf: SpriteShelf<T>, sizes: Sizes, name: string, n: number, fits: (sprite: T) => boolean = () => true): T | undefined {
  let best: T | undefined
  for (const size of sizes.get(name) ?? []) {
    const sprite = shelf.get(`${name}|${size}`)
    if (sprite !== undefined && fits(sprite) && (best === undefined || Math.abs(Math.log(size / n)) < Math.abs(Math.log(best.n / n)))) {
      best = sprite
    }
  }
  return best
}
