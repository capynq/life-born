import { SPECK_PX } from './edges.constants'

/* Sinks the small lone patches of open sea into the deep water round them; one that touches shallows or a shore stays. */
export function sinkSpecks(kind: Uint8Array, w: number, h: number, sea: number, deep: number): void {
  const seen = new Uint8Array(kind.length)
  const patch: number[] = []
  for (let start = 0; start < kind.length; start++) {
    if (kind[start] !== sea || seen[start] === 1) {
      continue
    }
    patch.length = 0
    patch.push(start)
    seen[start] = 1
    let alone = true
    for (let k = 0; k < patch.length; k++) {
      const i = patch[k]
      const x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * (h - 1) ? i + w : -1]) {
        if (j < 0 || kind[j] === deep) {
          continue
        }
        if (kind[j] !== sea) {
          alone = false
        } else if (seen[j] === 0) {
          seen[j] = 1
          patch.push(j)
        }
      }
    }
    if (alone && patch.length < SPECK_PX) {
      for (const i of patch) {
        kind[i] = deep
      }
    }
  }
}
