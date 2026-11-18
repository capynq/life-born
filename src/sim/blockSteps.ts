export interface BlockSettings {
  eta: number
  maxRung: number
  speedEta: number
}

/* the step must also stay under speedEta of a softening length of travel, so fast bodies never sit on a slow rung */
export function gravityRung(g2: number, v2: number, dt: number, softening: number, settings: BlockSettings): number {
  const accelLimit = settings.eta * settings.eta * softening
  const speedLimit = settings.speedEta * settings.speedEta * softening * softening
  let rung = settings.maxRung
  while (rung > 0) {
    const span2 = 4 ** rung * dt * dt
    if (g2 * span2 <= accelLimit && v2 * span2 <= speedLimit) {
      break
    }
    rung--
  }
  return rung
}

export function alignedRung(step: number, maxRung: number): number {
  let rung = 0
  while (rung < maxRung && step % 2 ** (rung + 1) === 0) {
    rung++
  }
  return rung
}
