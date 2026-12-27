import type { GroundKey } from '../finds'

/* What he may look for on a ground and not find. */
export type Lack = 'iron' | 'water'

/* A ground he stood on, what he saw there and what it had none of. */
export interface Stood extends GroundKey {
  has?: Lack[]
  bare?: Lack[]
  /* What its world was like then. */
  kind?: string
}

/* So many of them are kept, the newest. */
const MOST = 160

const copyOf = ({ has, bare, ...k }: Stood): Stood => ({ ...k, ...(has === undefined ? {} : { has: [...has] }), ...(bare === undefined ? {} : { bare: [...bare] }) })

function put(at: Stood, list: 'has' | 'bare', lack: Lack, on: boolean): void {
  if ((at[list]?.includes(lack) ?? false) === on) {
    return
  }
  const left = (at[list] ?? []).filter((k) => k !== lack)
  if (on) {
    left.push(lack)
  }
  if (left.length === 0) {
    delete at[list]
  } else {
    at[list] = left
  }
}

/* Where he has stood, so that nothing leads him twice to the same empty ground. */
export class Trodden {
  private list: Stood[]

  constructor(kept: readonly Stood[] = []) {
    this.list = kept.map(copyOf)
  }

  /* Undefined while there is none. */
  get state(): Stood[] | undefined {
    return this.list.length === 0 ? undefined : this.list.map(copyOf)
  }

  /* He stands there. */
  stands({ sysId, slot, moon, spot }: GroundKey, kind?: string): Stood {
    const known = this.on(slot, moon, kind).find((k) => k.spot === spot)
    if (known !== undefined) {
      return known
    }
    const fresh: Stood = { sysId, slot, moon, spot, ...(kind === undefined ? {} : { kind }) }
    this.list.push(fresh)
    this.list.splice(0, this.list.length - MOST)
    return fresh
  }

  /* He saw some there, or it has none of it. */
  marks(key: GroundKey, lack: Lack, bare: boolean, kind?: string): void {
    const at = this.stands(key, kind)
    put(at, 'bare', lack, bare)
    put(at, 'has', lack, !bare)
  }

  /* The last of what he saw there is gone. */
  spent(key: GroundKey, lack: Lack, kind?: string): void {
    put(this.stands(key, kind), 'has', lack, false)
  }

  /* The grounds of one world. While he slept for ages it may have become another: then nothing he knows of it holds, and it is forgotten. */
  on(slot: number, moon: number, kind?: string): readonly Stood[] {
    const of = (k: Stood): boolean => k.slot === slot && k.moon === moon
    if (kind !== undefined && this.list.some((k) => of(k) && k.kind !== undefined && k.kind !== kind)) {
      this.list = this.list.filter((k) => !of(k) || k.kind === undefined || k.kind === kind)
    }
    return this.list.filter(of)
  }

  /* How long ago he stood on that world: the higher the later, -1 for never. */
  since(slot: number, moon: number): number {
    return this.list.reduce((last, k, n) => (k.slot === slot && k.moon === moon ? n : last), -1)
  }
}
