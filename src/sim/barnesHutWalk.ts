import type { BarnesHutGravity } from './barnesHut'

export function gather(s: BarnesHutGravity): void {
  if (s.periodic.on) {
    gatherPeriodic(s)
    return
  }
  const { nodeMass, nodeX, nodeY, nodeSxx, nodeSxy, nodeSyy, listNodes, gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy } = s
  for (let k = 0; k < s.listNodeCount; k++) {
    const v = listNodes[k]
    gatherX[k] = nodeX[v]
    gatherY[k] = nodeY[v]
    gatherM[k] = nodeMass[v]
    gatherSxx[k] = nodeSxx[v]
    gatherSxy[k] = nodeSxy[v]
    gatherSyy[k] = nodeSyy[v]
  }
  gatherSoftening(s)
}

function gatherSoftening(s: BarnesHutGravity): void {
  if (!s.mixed) {
    return
  }
  const { nodeE, listNodes, gatherE } = s
  for (let k = 0; k < s.listNodeCount; k++) {
    gatherE[k] = nodeE[listNodes[k]]
  }
}

export function walk(s: BarnesHutGravity, minX: number, maxX: number, minY: number, maxY: number): void {
  if (s.periodic.on) {
    walkPeriodic(s, minX, maxX, minY, maxY)
    return
  }
  const { nodeMass, nodeX, nodeY, nodeHalf, nodeOffset, nodeFirst, nodeStart, nodeEnd, listNodes, rangeStart, rangeEnd, stack, invTheta } = s
  let listCount = 0
  let ranges = 0
  let rangeBodies = 0
  let top = 0
  stack[top++] = 0
  while (top > 0) {
    const node = stack[--top]
    if (nodeMass[node] === 0) {
      continue
    }
    const px = nodeX[node]
    const py = nodeY[node]
    const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0
    const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0
    const lim = 2 * nodeHalf[node] * invTheta + nodeOffset[node]
    if (dx * dx + dy * dy > lim * lim) {
      listNodes[listCount++] = node
      continue
    }
    const first = nodeFirst[node]
    if (first === -1) {
      rangeStart[ranges] = nodeStart[node]
      rangeEnd[ranges] = nodeEnd[node]
      rangeBodies += nodeEnd[node] - nodeStart[node]
      ranges++
      continue
    }
    stack[top++] = first + 3
    stack[top++] = first + 2
    stack[top++] = first + 1
    stack[top++] = first
  }
  s.listNodeCount = listCount
  s.rangeCount = ranges
  s.rangeBodyCount = rangeBodies
}

function gatherPeriodic(s: BarnesHutGravity): void {
  const { nodeMass, nodeX, nodeY, nodeSxx, nodeSxy, nodeSyy, listNodes, listShiftX, listShiftY, gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy } = s
  for (let k = 0; k < s.listNodeCount; k++) {
    const v = listNodes[k]
    gatherX[k] = nodeX[v] + listShiftX[k]
    gatherY[k] = nodeY[v] + listShiftY[k]
    gatherM[k] = nodeMass[v]
    gatherSxx[k] = nodeSxx[v]
    gatherSxy[k] = nodeSxy[v]
    gatherSyy[k] = nodeSyy[v]
  }
  gatherSoftening(s)
}

/* Minimum image about the group centre: an accepted node pulls from its centre of mass's nearest image; a leaf is shifted whole by its cell's nearest image, or pair by pair when its cell, widened by the group's half-extent, reaches past half the period. */
function walkPeriodic(s: BarnesHutGravity, minX: number, maxX: number, minY: number, maxY: number): void {
  const { nodeMass, nodeX, nodeY, nodeHalf, nodeOffset, nodeFirst, nodeStart, nodeEnd, nodeCX, nodeCY, listNodes, listShiftX, listShiftY, rangeStart, rangeEnd, rangeShiftX, rangeShiftY, rangeWrap, stack, invTheta } = s
  const size = s.periodic.size
  const halfSize = 0.5 * size
  const gx = 0.5 * (minX + maxX)
  const gy = 0.5 * (minY + maxY)
  const ex = 0.5 * (maxX - minX)
  const ey = 0.5 * (maxY - minY)
  let listCount = 0
  let ranges = 0
  let rangeBodies = 0
  let top = 0
  stack[top++] = 0
  while (top > 0) {
    const node = stack[--top]
    if (nodeMass[node] === 0) {
      continue
    }
    const mdx = nodeX[node] - gx
    const mdy = nodeY[node] - gy
    const mx = mdx > halfSize ? -size : mdx < -halfSize ? size : 0
    const my = mdy > halfSize ? -size : mdy < -halfSize ? size : 0
    const px = nodeX[node] + mx
    const py = nodeY[node] + my
    const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0
    const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0
    const lim = 2 * nodeHalf[node] * invTheta + nodeOffset[node]
    if (dx * dx + dy * dy > lim * lim) {
      listNodes[listCount] = node
      listShiftX[listCount] = mx
      listShiftY[listCount] = my
      listCount++
      continue
    }
    const first = nodeFirst[node]
    if (first === -1) {
      const h = nodeHalf[node]
      const cdx = nodeCX[node] - gx
      const cdy = nodeCY[node] - gy
      const sx = cdx > halfSize ? -size : cdx < -halfSize ? size : 0
      const sy = cdy > halfSize ? -size : cdy < -halfSize ? size : 0
      rangeStart[ranges] = nodeStart[node]
      rangeEnd[ranges] = nodeEnd[node]
      rangeShiftX[ranges] = sx
      rangeShiftY[ranges] = sy
      rangeWrap[ranges] = Math.abs(cdx + sx) + h + ex > halfSize || Math.abs(cdy + sy) + h + ey > halfSize ? 1 : 0
      rangeBodies += nodeEnd[node] - nodeStart[node]
      ranges++
      continue
    }
    stack[top++] = first + 3
    stack[top++] = first + 2
    stack[top++] = first + 1
    stack[top++] = first
  }
  s.listNodeCount = listCount
  s.rangeCount = ranges
  s.rangeBodyCount = rangeBodies
}
