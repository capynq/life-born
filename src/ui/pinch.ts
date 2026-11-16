export interface Point {
  x: number
  y: number
}

export interface PinchStep {
  ratio: number
  midX: number
  midY: number
  distance: number
}

export function pinchDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function pinchStep(previousDistance: number, a: Point, b: Point): PinchStep | null {
  const distance = pinchDistance(a, b)
  if (previousDistance <= 0 || distance <= 0) {
    return null
  }
  return {
    ratio: distance / previousDistance,
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
    distance,
  }
}
