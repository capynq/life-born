import { configUniverseDefaults, linkedSeed } from '../../save/boot'
import { noteBegun } from '../../save/begun'
import { readIndex } from '../../save/db'
import { universeKey, type UniverseOptions } from '../../save/format'
import { localIndexStorage } from '../../save/persist'
import type { StartEnv } from '../../save/startup'
import type { Made } from './pack'
import { SEEK_MS } from './ready.constants'
import { takeMade, type Late } from './shelf'

/* What a new Story begins from: a universe made already, or a seed that is run up now. `early`: a star is taken as soon as there is any. */
export interface Begins {
  seed: number
  made: Made | null
  early: boolean
}

/* One looked for beside other work: `begins` is there once it is known. One that is not known in time is given up, and a young universe does. */
export class Sought {
  begins?: Begins
  private due = Infinity
  private timer?: ReturnType<typeof setTimeout>

  constructor(private readonly instead: Begins, private readonly waits: { most: number; pressed: number }) {
    this.within(waits.most)
  }

  /* She has pressed, and waits in the dark. */
  hurry(): void {
    this.within(this.waits.pressed)
  }

  /* The first answer stands. */
  settle(begins: Begins = this.instead): void {
    if (this.begins === undefined) {
      this.begins = begins
      clearTimeout(this.timer)
    }
  }

  private within(ms: number): void {
    const due = performance.now() + ms
    if (this.begins === undefined && due < this.due) {
      this.due = due
      clearTimeout(this.timer)
      this.timer = setTimeout(() => this.settle(), ms)
    }
  }
}

export function seek(seed: number, options: UniverseOptions, env: StartEnv, waits: { most: number; pressed: number } = SEEK_MS): Sought {
  const sought = new Sought({ seed, made: null, early: true }, waits)
  void beginsFor(seed, options, env, () => sought.begins !== undefined).then(
    (begins) => sought.settle(begins),
    /* No store to ask: the plan's own seed is run up. */
    () => sought.settle(),
  )
  return sought
}

/* A seed that was asked for, by the address or to be begun once more, runs as it always has. */
export async function beginsFor(seed: number, options: UniverseOptions, env: StartEnv, late: Late = () => false): Promise<Begins> {
  if (linkedSeed(location.search) === seed || env.replaces === universeKey(seed, options)) {
    return { seed, made: null, early: false }
  }
  const usual = universeKey(seed, options) === universeKey(seed, configUniverseDefaults())
  const kept = readIndex(localIndexStorage()).filter((entry) => entry.key !== env.replaces).map((entry) => entry.seed)
  const made = usual ? await takeMade(kept, late) : null
  if (made === null) {
    return { seed, made, early: true }
  }
  /* A reload before the first save goes on as Story with this seed. */
  noteBegun({ seed: made.seed, mode: 'story', replaces: env.replaces })
  return { seed: made.seed, made, early: false }
}
