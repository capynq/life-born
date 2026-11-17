import { Kind } from '../sim/bodies'

const KIND_NAMES: ReadonlyMap<number, string> = new Map<number, string>([
  [Kind.Dust, 'GAS CLOUD'],
  [Kind.Planet, 'PLANET'],
  [Kind.Star, 'STAR'],
  [Kind.BlackHole, 'BLACK HOLE'],
  [Kind.Comet, 'COMET'],
  [Kind.DarkMatter, 'DARK MATTER'],
  [Kind.Probe, 'PROBE'],
  [Kind.WhiteDwarf, 'WHITE DWARF'],
  [Kind.NeutronStar, 'PULSAR'],
])

export interface CardLines {
  title: string
  mass: string
  speed: string
  position: string
}

export function kindName(kind: number): string {
  return KIND_NAMES.get(kind) ?? 'BODY'
}

export function describe(kind: number, mass: number): string {
  return `${kindName(kind)} · ${mass.toFixed(1)}`
}

export function speedLabel(speed: number, paused: boolean): string {
  if (paused) {
    return 'PAUSED'
  }
  return `${Math.round(speed * 100) / 100}x`
}

export function cardLines(
  kind: number,
  id: number,
  mass: number,
  vx: number,
  vy: number,
  x: number,
  y: number,
): CardLines {
  return {
    title: `${kindName(kind)} #${id}`,
    mass: `MASS ${mass.toFixed(1)}`,
    speed: `SPEED ${Math.hypot(vx, vy).toFixed(1)}`,
    position: `POSITION ${Math.round(x)}, ${Math.round(y)}`,
  }
}
