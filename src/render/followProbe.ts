export interface ProbeSample {
  starX: number
  starY: number
  planetX: number
  planetY: number
  targetX: number
  targetY: number
  camX: number
  camY: number
  alpha: number
  simTime: number
  dtMs: number
}

export interface ProbeStats {
  frames: number
  starRangeX: number
  starRangeY: number
  starStepP95: number
  planetRangeX: number
  planetRangeY: number
  targetRangeX: number
  targetRangeY: number
  planetOffsetJerkP95: number
  alphaClampedShare: number
  alphaBackwardShare: number
  dtP95Ms: number
}

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) {
    return 0
  }
  const sorted = values.slice().sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return sorted[index]
}

function range(values: readonly number[]): number {
  if (values.length === 0) {
    return 0
  }
  let lo = values[0]
  let hi = values[0]
  for (const v of values) {
    if (v < lo) {
      lo = v
    }
    if (v > hi) {
      hi = v
    }
  }
  return hi - lo
}

export function followStats(samples: readonly ProbeSample[]): ProbeStats {
  const n = samples.length
  const pick = (f: (s: ProbeSample) => number): number[] => samples.map(f)
  const starSteps: number[] = []
  const jerks: number[] = []
  const dts: number[] = []
  let clamped = 0
  let backward = 0
  for (let i = 0; i < n; i++) {
    dts.push(samples[i].dtMs)
    if (samples[i].alpha >= 1) {
      clamped++
    }
    if (i > 0) {
      starSteps.push(Math.hypot(samples[i].starX - samples[i - 1].starX, samples[i].starY - samples[i - 1].starY))
      if (samples[i].simTime < samples[i - 1].simTime) {
        backward++
      }
    }
    if (i > 1) {
      const ox = (k: number): number => samples[k].planetX - samples[k].starX
      const oy = (k: number): number => samples[k].planetY - samples[k].starY
      const ax = ox(i) - 2 * ox(i - 1) + ox(i - 2)
      const ay = oy(i) - 2 * oy(i - 1) + oy(i - 2)
      jerks.push(Math.hypot(ax, ay))
    }
  }
  return {
    frames: n,
    starRangeX: range(pick((s) => s.starX)),
    starRangeY: range(pick((s) => s.starY)),
    starStepP95: percentile(starSteps, 0.95),
    planetRangeX: range(pick((s) => s.planetX)),
    planetRangeY: range(pick((s) => s.planetY)),
    targetRangeX: range(pick((s) => s.targetX)),
    targetRangeY: range(pick((s) => s.targetY)),
    planetOffsetJerkP95: percentile(jerks, 0.95),
    alphaClampedShare: n === 0 ? 0 : clamped / n,
    alphaBackwardShare: n < 2 ? 0 : backward / (n - 1),
    dtP95Ms: percentile(dts, 0.95),
  }
}
