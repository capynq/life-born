import type { BangStage } from '../app/bangStage'

export interface BangHooks {
  /* This start's draw, the show's seconds since the burst (null before it and once it is over) and the world rate held for it. */
  bangInfo(): { key: number; age: number | null; held: number | null }
}

export function installBangHooks(stage: BangStage): void {
  const target = window as Window & { __lifeborn?: Partial<BangHooks> }
  Object.assign((target.__lifeborn ??= {}), {
    bangInfo: () => ({ key: stage.key, age: stage.age, held: stage.hold.rate() }),
  } satisfies BangHooks)
}
