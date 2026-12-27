import { clamp } from '../../../base/math'
import { CELLS, GLOWS } from '../../../station/faults/faults.constants'
import { gladness, ore, ring } from '../cast'
import { hero } from '../figures'
import { CORD, DECK, ROPE, WARM } from '../film.constants'
import type { Film } from '../films'
import type { Stage } from '../stage'

/* What is done in the rooms of a dead station: a cell goes into its box, a cable is closed between two of its bows, a cell is gone for, and a stuck door is drawn up by the line. */
export type Dead = 'cellSet' | 'cableWeld' | 'cellSeek' | 'doorLine'

const { top: TOP, plates: PLATES, edge: EDGE, hollow: HOLLOW } = DECK
const FEET = TOP - 1
const ROOF = 4
const BOX = { x: 46, y: 17, half: 5 } as const
/* Two ends of a cable, and between them the gap his flame goes along. */
const TORN = { x: 40, y: 18, half: 8 } as const
const DOOR = { x: 40, wide: 6, grip: 9 } as const

/* A room seen from the side, `lit` of the way up from the dark. */
function room({ s }: Stage, lit: number): void {
  for (let j = 0; j < s.h; j++) {
    for (let i = 0; i < s.w; i++) {
      const hard = j < ROOF || j >= TOP
      const seam = i % 15 === 14 || j === 26
      s.ink(i, j, HOLLOW)
      s.ink(i, j, j === TOP ? EDGE : PLATES[hard ? 1 : 0], hard ? 0.55 + 0.45 * lit : (seam ? 0.35 : 0.7) + 0.3 * lit)
    }
  }
  if (lit > 0) {
    s.glow(30, ROOF + 2, 34, WARM, 0.55 * lit, 6)
  }
}

/* It shines of itself. */
function cell(k: Stage, x: number, y: number, a = 1): void {
  k.s.glow(x, y, 11, GLOWS.cell, 0.75 * a, 5)
  if (a === 1) {
    ore(k, 'cell', x, y, 0)
  } else {
    k.s.stroke(x, y - 4, x, y + 4, GLOWS.cell, a)
    k.s.stroke(x + 1, y - 4, x + 1, y + 4, CELLS.core, a * 0.7)
  }
}

/* The box on the wall that starves: its mouth is dark and its rim glows for what it wants. */
function box({ s, t }: Stage, x: number, y: number, fed: boolean): void {
  const { half } = BOX
  for (let j = -half - 2; j <= half + 2; j++) {
    for (let i = -half; i <= half; i++) {
      const rim = Math.abs(i) === half || Math.abs(j) === half + 2
      s.ink(x + i, y + j, rim ? (fed ? GLOWS.cell : GLOWS.hungry) : HOLLOW)
    }
  }
  if (!fed) {
    s.glow(x, y, 14, GLOWS.hungry, 0.4 + 0.12 * Math.sin(t * GLOWS.slow * 2), 5)
  }
}

const onCord = (k: Stage, x: number, y: number, to: { x: number; y: number }): void => {
  k.s.stroke(x, y, to.x, to.y, CORD, 0.6)
  cell(k, to.x, to.y)
}

/* One bow over the gap, another form each moment. */
function bow({ s, t }: Stage, a: number): void {
  const { x, y, half } = TORN
  let [px, py]: number[] = [x - half, y]
  for (let n = 1; n <= 6; n++) {
    const at = { x: x - half + (n / 6) * half * 2, y: n === 6 ? y : y - 2 + Math.sin(n * 2.3 + Math.floor(t * 9) * 1.9) * 4 }
    s.stroke(px, py, at.x, at.y, GLOWS.arc, a)
    ;[px, py] = [at.x, at.y]
  }
  s.glow(x, y, 20, GLOWS.arc, 0.6 * a, 5)
}

export const DEAD: Record<Dead, Film> = {
  cellSet: { lasts: 3.6, down: [0.26, 0.38], still: [0.2, 0.86], play: (k) => {
    const goes = k.at(0.36, 0.56)
    const lit = k.at(0.6, 0.78)
    const him = { x: 26, y: FEET }
    room(k, lit)
    box(k, BOX.x, BOX.y, goes === 1)
    if (goes === 0) {
      ring(k, BOX.x, BOX.y, 10)
      onCord(k, him.x, him.y - 9, { x: 13, y: 17 })
    } else {
      cell(k, 13 + (BOX.x - 13) * goes, 17 + (BOX.y - 17) * goes - Math.sin(goes * Math.PI) * 7)
    }
    hero(k, him.x, him.y)
    gladness(k, BOX.x, BOX.y, (k.f - 0.58) / 0.26)
    k.hand(BOX.x, BOX.y)
  } },

  /* It spits, it is quiet, and only then the key goes down. */
  cableWeld: { lasts: 4.4, down: [0.36, 0.76], still: [0.12, 0.6], only: (_, toward) => toward, play: (k) => {
    const { x, y, half } = TORN
    const spits = k.at(0, 0.05) * (1 - k.at(0.22, 0.3))
    const done = k.f > 0.76
    const upTo = done ? 1 : k.down ? clamp(k.held) : 0
    room(k, k.at(0.8, 0.94))
    for (const side of [-1, 1]) {
      k.s.stroke(x + side * half, y, x + side * 30, y - 9, EDGE)
      k.s.stroke(x + side * half, y + 1, x + side * 30, y - 8, PLATES[1])
      k.s.glow(x + side * half, y, 5, GLOWS.cable, 0.7 * (1 - k.at(0.7, 0.78)), 4)
    }
    if (upTo > 0) {
      k.s.stroke(x - half, y, x - half + upTo * half * 2, y, done ? EDGE : GLOWS.cable)
    }
    if (spits > 0) {
      bow(k, spits)
    }
    const him = 15 + k.at(0.24, 0.34) * 7
    hero(k, him, FEET, { gait: k.in(0.24, 0.34) ? k.f * 20 : 0 })
    if (k.down) {
      const tip = { x: x - half + upTo * half * 2, y }
      k.s.beam(him + 3, FEET - 8, tip.x, tip.y, GLOWS.arc, 0.6)
      k.s.glow(tip.x, tip.y, 13, WARM, 0.85, 5)
      k.s.disc(tip.x, tip.y, 1, [255, 253, 240])
    }
    gladness(k, x, y, (k.f - 0.76) / 0.22)
  } },

  /* The box shows what it wants, the points lead there, and he goes and has it. */
  cellSeek: { lasts: 3.6, down: [0.24, 0.72], still: [0.12, 0.86], only: (_, toward) => toward, play: (k) => {
    const f = k.at(0.24, 0.7)
    const has = k.at(0.74, 0.84)
    const [from, lies] = [9, { x: 50, y: 25 }]
    const him = 17 + f * 21
    room(k, 0)
    box(k, from, 16, false)
    cell(k, from, 16, 0.45 + 0.3 * Math.sin(k.t * 2.4))
    for (let n = 0; n < 6; n++) {
      const g = ((n + ((k.t * 0.8) % 1)) / 6) * (1 - has)
      const x = from + 6 + g * (lies.x - from - 9)
      if (x > him - 4) {
        k.s.ink(x, 16 + g * (lies.y - 16), GLOWS.cell, 0.9)
        k.s.glow(x, 16 + g * (lies.y - 16), 3, GLOWS.cell, 0.6, 3)
      }
    }
    if (has > 0) {
      onCord(k, him, FEET - 9, { x: lies.x + (him - 12 - lies.x) * has, y: lies.y - 8 * has - Math.sin(has * Math.PI) * 10 })
    } else {
      cell(k, lies.x, lies.y)
      ring(k, lies.x, lies.y, 7)
    }
    hero(k, him, FEET, { gait: f > 0 && f < 1 ? f * 5 : 0 })
  } },

  /* His hook bites on the slab, and as long as the key is down it goes up. */
  doorLine: { lasts: 3.8, down: [0.16, 0.76], still: [0.34, 0.72], only: () => 'w', play: (k) => {
    const up = k.at(0.32, 0.72)
    const flies = k.at(0.16, 0.26)
    const on = k.f > 0.8
    const him = 14 + k.at(0.8, 0.98) * 34
    const low = TOP - up * (TOP - ROOF - 2)
    room(k, 0.15)
    for (let j = ROOF; j < TOP; j++) {
      for (let i = 0; i < DOOR.wide; i++) {
        k.s.ink(DOOR.x + i, j, j >= low ? HOLLOW : i === 0 || j >= low - 1 ? EDGE : PLATES[(j + i) % 7 === 0 ? 1 : 2])
      }
    }
    const grip = { x: DOOR.x, y: low - DOOR.grip }
    if (!on && flies > 0) {
      k.s.stroke(him + 3, FEET - 9, him + 3 + (grip.x - him - 3) * flies, FEET - 9 + (grip.y - FEET + 9) * flies, ROPE)
    } else if (!on) {
      ring(k, grip.x, grip.y, 5)
    }
    hero(k, him, FEET, { gait: on && k.f < 0.98 ? k.f * 30 : 0, bent: k.in(0.3, 0.72) && Math.sin(k.t * 7) > 0 })
  } },
}
