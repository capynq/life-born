export const ENGULF = { coefficient: 0.4, massRef: 12, min: 0.1, max: 1.2 } as const

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value))
}

export function engulfX(massAtGiant: number): number {
  return clamp(ENGULF.coefficient * Math.sqrt(Math.max(0, massAtGiant) / ENGULF.massRef), ENGULF.min, ENGULF.max)
}

export function giantEngulfX(mass: number, fuel: number, giantFrom: number): number {
  const t = clamp((fuel - giantFrom) / (1 - giantFrom), 0, 1)
  return engulfX(mass) * t * t * (3 - 2 * t)
}
