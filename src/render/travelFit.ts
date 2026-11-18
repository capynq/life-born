export const TRAVEL_EDGE_MARGIN_PX = 28

export interface TravelPoint {
  x: number
  y: number
}

export type TravelLeg = 'out' | 'across'

export interface TravelPhase {
  next: 'across' | 'arrive'
  applySelection: boolean
}

export function fitTravelZoom(points: readonly TravelPoint[], viewW: number, viewH: number, zoom: number, minZoom: number, marginPx = TRAVEL_EDGE_MARGIN_PX): number {
  let diameter = 0
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      diameter = Math.max(diameter, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y))
    }
  }
  if (diameter <= 0) {
    return zoom
  }
  const half = Math.min(viewW, viewH) / 2 - marginPx
  if (half <= 0) {
    return minZoom
  }
  return Math.max(minZoom, Math.min(zoom, half / diameter))
}

export function travelPhase(leg: TravelLeg): TravelPhase {
  return leg === 'out' ? { next: 'across', applySelection: false } : { next: 'arrive', applySelection: true }
}
