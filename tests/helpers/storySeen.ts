import { GIRTH } from '../../src/story/land/edge/edge.constants'
import type { LandScene } from '../../src/story/land/landScene'

export interface Seen {
  what: string
  col: number
  row: number
}

/* All that lies, stands or floats in the picture, by its place in the world, whatever ground is under her; `rim`: what is nearer to the end of the picture is left out. */
export function seenOf({ here, near, camera, villages, works, beasts, currents }: LandScene, rim = 0): Seen[] {
  const g = here.ground!
  const eye = camera.middle(g, near)
  const half = near.halfAt(near.whole)
  const all = (what: string, list: readonly { col: number; row: number }[]): Seen[] => list
    .filter(({ col, row }) => Math.abs(col - eye.col) < half.x - rim && Math.abs(row - eye.row) < half.y - rim)
    .map(({ col, row }) => ({ what, col: col + g.at.col, row: row + g.at.row }))
  const homes = [...g.hamlets, ...g.ruins]
  const { wreck, things } = works.bench.yard
  return [
    ...all('house', homes.flatMap((k) => k.huts)),
    ...all('hearth', homes.map((k) => k.hearth)),
    ...all('field', homes.flatMap((k) => k.plots)),
    ...all('stone', homes.flatMap((k) => (k.stone === null ? [] : [k.stone]))),
    ...all('boat', villages.folk.places.flatMap((k) => k.boats)),
    ...all('folk', villages.folk.all.filter((k) => !k.hidden)),
    ...things.flatMap((k) => all(`${k.kind} ${k.id}`, [k])),
    ...beasts.herds.flatMap((h) => h.all.flatMap((k) => all(`beast ${h.spot}/${h.which}/${k.id}${k.dead ? ' dead' : ''}`, [k]))),
    ...all('lamp', currents.lamps),
    ...all('scar', currents.burns.scars.map((k) => k.at)),
    ...all('tree', g.trees),
    ...all('boulder', g.stones),
    ...all('islet', g.isles ?? []),
    ...all('lake', g.lake === undefined ? [] : [g.lake]),
    ...all('wreck', wreck === null ? [] : [wreck]),
  ]
}

/* The short way round the world. */
const round = (d: number, all: number): number => d - Math.round(d / all) * all

/* What one saw and sees no more, or sees and did not see before: nobody moves further than `most` meanwhile. */
export function changes(was: readonly Seen[], now: readonly Seen[], most = 4): string[] {
  const isIn = (all: readonly Seen[], k: Seen): boolean => all.some((q) => q.what === k.what && Math.hypot(round(q.col - k.col, GIRTH.col), round(q.row - k.row, GIRTH.row)) < most)
  const told = (sign: string, all: readonly Seen[]): string[] => all.map(({ what, col, row }) => `${sign} ${what} ${Math.round(col)},${Math.round(row)}`)
  return [...told('-', was.filter((k) => !isIn(now, k))), ...told('+', now.filter((k) => !isIn(was, k)))]
}
