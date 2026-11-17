export function partitionLeaves(
  leafNodes: Int32Array,
  nodeStart: Int32Array,
  nodeEnd: Int32Array,
  leafCount: number,
  parts: number,
  out: Int32Array,
): Int32Array {
  let total = 0
  for (let l = 0; l < leafCount; l++) {
    const node = leafNodes[l]
    total += nodeEnd[node] - nodeStart[node]
  }
  out[0] = 0
  let cumulative = 0
  let l = 0
  for (let j = 1; j < parts; j++) {
    const target = (total * j) / parts
    while (l < leafCount && cumulative < target) {
      const node = leafNodes[l]
      cumulative += nodeEnd[node] - nodeStart[node]
      l++
    }
    out[j] = l
  }
  out[parts] = leafCount
  return out
}
