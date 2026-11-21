import type { BarnesHutGravity } from './barnesHut'

export function accumulate(s: BarnesHutGravity, xi: number, yi: number, self: number, G: number, eps2: number): void {
  if (s.mixed && eps2 < s.top) {
    if (s.periodic.on) {
      accumulatePeriodicMixed(s, xi, yi, self, G, eps2)
    } else {
      accumulateMixed(s, xi, yi, self, G, eps2)
    }
    return
  }
  if (s.periodic.on) {
    accumulatePeriodic(s, xi, yi, self, G, eps2)
    return
  }
  const { gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, sortedX, sortedY, sortedM } = s
  const listCount = s.listNodeCount
  const ranges = s.rangeCount
  let axi = 0
  let ayi = 0
  const quadrupole = s.quadrupole
  for (let k = 0; k < listCount; k++) {
    const dx = gatherX[k] - xi
    const dy = gatherY[k] - yi
    const d2 = dx * dx + dy * dy
    const r2 = d2 + eps2
    const inv = 1 / (r2 * Math.sqrt(r2))
    const f = G * gatherM[k] * inv
    axi += f * dx
    ayi += f * dy
    if (quadrupole) {
      /* second-order Taylor term of the softened potential: a = G[(7.5 q C - 1.5 T B) d - 3 B S d], B = r2^-5/2, C = r2^-7/2 */
      const bq = inv / r2
      const cq = bq / r2
      const sxx = gatherSxx[k]
      const sxy = gatherSxy[k]
      const syy = gatherSyy[k]
      const sdx = sxx * dx + sxy * dy
      const sdy = sxy * dx + syy * dy
      const q = dx * sdx + dy * sdy
      const trace = sxx + syy
      const c = 7.5 * q * cq - 1.5 * trace * bq
      axi += G * (c * dx - 3 * sdx * bq)
      ayi += G * (c * dy - 3 * sdy * bq)
    }
  }
  for (let r = 0; r < ranges; r++) {
    for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
      if (j === self) {
        continue
      }
      const dx = sortedX[j] - xi
      const dy = sortedY[j] - yi
      const r2 = dx * dx + dy * dy + eps2
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * sortedM[j] * inv
      axi += f * dx
      ayi += f * dy
    }
  }
  s.accX = axi
  s.accY = ayi
}

function accumulatePeriodic(s: BarnesHutGravity, xi: number, yi: number, self: number, G: number, eps2: number): void {
  const { gatherX, gatherY, gatherM, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, rangeShiftX, rangeShiftY, rangeWrap, sortedX, sortedY, sortedM } = s
  const size = s.periodic.size
  const invSize = 1 / size
  const listCount = s.listNodeCount
  const ranges = s.rangeCount
  let axi = 0
  let ayi = 0
  const quadrupole = s.quadrupole
  for (let k = 0; k < listCount; k++) {
    const dx = gatherX[k] - xi
    const dy = gatherY[k] - yi
    const r2 = dx * dx + dy * dy + eps2
    const inv = 1 / (r2 * Math.sqrt(r2))
    const f = G * gatherM[k] * inv
    axi += f * dx
    ayi += f * dy
    if (quadrupole) {
      const bq = inv / r2
      const cq = bq / r2
      const sxx = gatherSxx[k]
      const sxy = gatherSxy[k]
      const syy = gatherSyy[k]
      const sdx = sxx * dx + sxy * dy
      const sdy = sxy * dx + syy * dy
      const q = dx * sdx + dy * sdy
      const trace = sxx + syy
      const c = 7.5 * q * cq - 1.5 * trace * bq
      axi += G * (c * dx - 3 * sdx * bq)
      ayi += G * (c * dy - 3 * sdy * bq)
    }
  }
  for (let r = 0; r < ranges; r++) {
    const ox = rangeShiftX[r] - xi
    const oy = rangeShiftY[r] - yi
    const wrap = rangeWrap[r] === 1
    for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
      if (j === self) {
        continue
      }
      let dx = sortedX[j] + ox
      let dy = sortedY[j] + oy
      if (wrap) {
        dx = sortedX[j] - xi
        dy = sortedY[j] - yi
        dx -= size * Math.round(dx * invSize)
        dy -= size * Math.round(dy * invSize)
      }
      const r2 = dx * dx + dy * dy + eps2
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * sortedM[j] * inv
      axi += f * dx
      ayi += f * dy
    }
  }
  s.accX = axi
  s.accY = ayi
}

function accumulateMixed(s: BarnesHutGravity, xi: number, yi: number, self: number, G: number, ei: number): void {
  const { gatherX, gatherY, gatherM, gatherE, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, sortedX, sortedY, sortedM, sortedE } = s
  const listCount = s.listNodeCount
  const ranges = s.rangeCount
  let axi = 0
  let ayi = 0
  const quadrupole = s.quadrupole
  for (let k = 0; k < listCount; k++) {
    const dx = gatherX[k] - xi
    const dy = gatherY[k] - yi
    const ek = gatherE[k]
    const r2 = dx * dx + dy * dy + Math.max(ek, ei)
    const inv = 1 / (r2 * Math.sqrt(r2))
    const f = G * gatherM[k] * inv
    axi += f * dx
    ayi += f * dy
    if (quadrupole) {
      const bq = inv / r2
      const cq = bq / r2
      const sxx = gatherSxx[k]
      const sxy = gatherSxy[k]
      const syy = gatherSyy[k]
      const sdx = sxx * dx + sxy * dy
      const sdy = sxy * dx + syy * dy
      const q = dx * sdx + dy * sdy
      const trace = sxx + syy
      const c = 7.5 * q * cq - 1.5 * trace * bq
      axi += G * (c * dx - 3 * sdx * bq)
      ayi += G * (c * dy - 3 * sdy * bq)
    }
  }
  for (let r = 0; r < ranges; r++) {
    for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
      if (j === self) {
        continue
      }
      const dx = sortedX[j] - xi
      const dy = sortedY[j] - yi
      const ej = sortedE[j]
      const r2 = dx * dx + dy * dy + Math.max(ej, ei)
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * sortedM[j] * inv
      axi += f * dx
      ayi += f * dy
    }
  }
  s.accX = axi
  s.accY = ayi
}

function accumulatePeriodicMixed(s: BarnesHutGravity, xi: number, yi: number, self: number, G: number, ei: number): void {
  const { gatherX, gatherY, gatherM, gatherE, gatherSxx, gatherSxy, gatherSyy, rangeStart, rangeEnd, rangeShiftX, rangeShiftY, rangeWrap, sortedX, sortedY, sortedM, sortedE } = s
  const size = s.periodic.size
  const invSize = 1 / size
  const listCount = s.listNodeCount
  const ranges = s.rangeCount
  let axi = 0
  let ayi = 0
  const quadrupole = s.quadrupole
  for (let k = 0; k < listCount; k++) {
    const dx = gatherX[k] - xi
    const dy = gatherY[k] - yi
    const ek = gatherE[k]
    const r2 = dx * dx + dy * dy + Math.max(ek, ei)
    const inv = 1 / (r2 * Math.sqrt(r2))
    const f = G * gatherM[k] * inv
    axi += f * dx
    ayi += f * dy
    if (quadrupole) {
      const bq = inv / r2
      const cq = bq / r2
      const sxx = gatherSxx[k]
      const sxy = gatherSxy[k]
      const syy = gatherSyy[k]
      const sdx = sxx * dx + sxy * dy
      const sdy = sxy * dx + syy * dy
      const q = dx * sdx + dy * sdy
      const trace = sxx + syy
      const c = 7.5 * q * cq - 1.5 * trace * bq
      axi += G * (c * dx - 3 * sdx * bq)
      ayi += G * (c * dy - 3 * sdy * bq)
    }
  }
  for (let r = 0; r < ranges; r++) {
    const ox = rangeShiftX[r] - xi
    const oy = rangeShiftY[r] - yi
    const wrap = rangeWrap[r] === 1
    for (let j = rangeStart[r]; j < rangeEnd[r]; j++) {
      if (j === self) {
        continue
      }
      let dx = sortedX[j] + ox
      let dy = sortedY[j] + oy
      if (wrap) {
        dx = sortedX[j] - xi
        dy = sortedY[j] - yi
        dx -= size * Math.round(dx * invSize)
        dy -= size * Math.round(dy * invSize)
      }
      const ej = sortedE[j]
      const r2 = dx * dx + dy * dy + Math.max(ej, ei)
      const inv = 1 / (r2 * Math.sqrt(r2))
      const f = G * sortedM[j] * inv
      axi += f * dx
      ayi += f * dy
    }
  }
  s.accX = axi
  s.accY = ayi
}
