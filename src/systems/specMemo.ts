import { systemOfStar } from './seed'
import type { SystemSpec } from './types'

const SPEC_MEMO_CAP = 8192

const specMemo = new Map<number, { seed: number; spec: SystemSpec }>()

export function specFor(worldSeed: number, sysId: number): SystemSpec {
  const hit = specMemo.get(sysId)
  if (hit !== undefined && hit.seed === worldSeed) {
    return hit.spec
  }
  if (specMemo.size >= SPEC_MEMO_CAP) {
    specMemo.clear()
  }
  const spec = systemOfStar(worldSeed, sysId)
  specMemo.set(sysId, { seed: worldSeed, spec })
  return spec
}
