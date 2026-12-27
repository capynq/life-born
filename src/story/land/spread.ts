import type { ActRow } from '../../systems/acts'
import { LAND_RUNG } from '../../surface/lifeGate'
import { actTook, seedReach, seedWhy } from '../../systems/acts'
import { TAU } from '../base/math'
import { livingSeed } from '../system/sown'
import { CELL_PX, FORE, MAT_LEAST, MIDDLE } from './ground/ground.constants'
import { rungOf } from './ground/groundWorld'
import { moved } from './edge/moved'
import { apartBy, colOf, realCell, rowOf, shiftOf, spotAt, wayTo } from './edge/spots'
import type { Cell } from './here'
import type { News } from './ports'
import { MAP } from './spot'
import type { Patch } from './view/groundView'

/* Cells of the ground to a radian over the world. */
const RADIAN = (CELL_PX * MAP.cols) / TAU

/* Seconds in which a patch comes near its size: under the boots, and while one sleeps. */
const GROWS = { awake: 9, asleep: 1.4 }

/* A world's own first life, before any of it lives on land: mats along its shores, as its globe shows them. */
const MATS: readonly Patch[] = [{ col: 0, row: 0, r: Infinity, least: MAT_LEAST }]

const WET: ReadonlySet<string> = new Set(['temperate', 'ocean'])

/* The cell of the world's map under a place of the ground made about the cell `spot`. */
export function cellUnder(spot: number, at: Cell): number {
  return realCell(spotAt(colOf(spot) + Math.round((at.col - MIDDLE.col) / CELL_PX), rowOf(spot) + Math.round((at.row - MIDDLE.row) / FORE / CELL_PX)))
}

/* The middle of a cell of the map on that ground, the short way round the world. */
export function placeOnGround(spot: number, cell: number): Cell {
  const { cols, rows } = wayTo(spot, cell)
  return { col: MIDDLE.col + cols * CELL_PX, row: MIDDLE.row + rows * CELL_PX * FORE }
}

/* A place on one ground as it is called on another: the grounds lie side by side, and only over a pole it is as far as the map says. */
function besideOf({ at, spot: from, cell }: Sown, spot: number): Cell {
  const way = wayTo(spot, cell)
  const { cols, rows } = apartBy(spot, cell)
  return way.cols === cols && way.rows === rows ? moved(at, shiftOf(from, spot)) : placeOnGround(spot, cell)
}

interface Sown {
  sysId: number
  slot: number
  cell: number
  /* Where the boots stood, on the ground made about `spot`. */
  spot: number
  at: Cell
  year: number
}

/* The life the boots leave: sent to the sim once, and shown as far as the sim says it has come. */
export class Spread {
  readonly patches: Patch[] = []
  private world = { sysId: -1, slot: -1, spot: -1 }
  private sent = false
  private r = 0
  /* Where he stood when he first trod into each world's water, for as long as the page lives. */
  private readonly sown: Sown[] = []

  constructor(private readonly sow: (sysId: number, slot: number, cell: number) => void) {}

  begin(sysId: number, slot: number): void {
    this.world = { sysId, slot, spot: -1 }
    this.sent = false
    this.patches.length = 0
    this.r = 0
  }

  /* The planet he stands on; a moon has no people to wait for. */
  get place(): { sysId: number; slot: number } | undefined {
    const { sysId, slot } = this.world
    return slot < 0 ? undefined : { sysId, slot }
  }

  /* The cell of the map her ground is made about. */
  get spot(): number {
    return this.world.spot
  }

  stand(spot: number): void {
    this.world.spot = spot
  }

  /* A boot is in the water. The sim is asked once; what it would refuse is not even asked. True if life may take here. */
  wade(at: Cell, news: News): boolean {
    const { sysId, slot, spot } = this.world
    if (spot < 0 || slot < 0 || !actTook(seedWhy(news.mode, news.rung, news.peopled))) {
      return false
    }
    if (!this.sent && this.living(news) === null) {
      const cell = cellUnder(spot, at)
      this.sown.push({ sysId, slot, cell, spot, at: { col: at.col, row: at.row }, year: news.year })
      this.sent = true
      this.sow(sysId, slot, cell)
    }
    return true
  }

  /* The act whose life stands on this world now. */
  private living(news: News): ActRow | null {
    return livingSeed(news.acts, this.world.sysId, this.world.slot) ?? null
  }

  /* All that is green on the ground now: the world's own mats and what the boots left. On a world that was bare, only the latter. */
  shown(news: News): readonly Patch[] {
    const { prep } = news
    const own = prep !== null && WET.has(prep.cls) ? rungOf(prep) : 0
    const act = this.living(news)
    const wasBare = act === null ? this.patches.length > 0 && news.rung === 0 : act.why === 'took'
    if (wasBare || own <= 0 || own >= LAND_RUNG) {
      return this.patches
    }
    return this.patches.length === 0 ? MATS : [...MATS, ...this.patches]
  }

  /* An act is on its way or was refused: until its row says so, the page shows what the rule promised. */
  private rungNow(news: News): number {
    const { sysId, slot } = this.world
    const alive = this.living(news)
    if (alive !== null) {
      return alive.rung
    }
    const last = this.sown.at(-1)
    const answered = last === undefined || news.acts.some((a) => a.sysId === sysId && a.slot === slot && a.cell === last.cell && a.year >= last.year)
    return this.sent && !answered ? 1 : 0
  }

  /* What he brought here has died since: his boots may bring it again. */
  private hasDied(news: News): boolean {
    const last = this.sown.at(-1)
    return last !== undefined && this.living(news) === null && news.acts.some((a) => a.took && a.rung === 0 && a.sysId === last.sysId && a.slot === last.slot && a.cell === last.cell && a.year >= last.year)
  }

  step(dt: number, news: News, asleep: boolean): void {
    const { sysId, slot, spot } = this.world
    this.sent &&= !this.hasDied(news)
    const rung = spot < 0 || news.prep === null ? 0 : this.rungNow(news)
    if (rung <= 0) {
      this.patches.length = 0
      this.r = 0
      return
    }
    const cell = this.living(news)?.cell ?? this.sown.at(-1)?.cell ?? spot
    const stood = [...this.sown].reverse().find((k) => k.sysId === sysId && k.slot === slot && k.cell === cell)
    const at = stood === undefined ? placeOnGround(spot, cell) : besideOf(stood, spot)
    const to = seedReach(rung) * RADIAN
    this.r += (to - this.r) * (1 - Math.exp(-dt / (asleep ? GROWS.asleep : GROWS.awake)))
    this.patches[0] = { col: at.col, row: at.row, r: this.r }
  }

  /* What has grown meanwhile is there when one comes down on it. */
  settle(news: News): void {
    this.step(Infinity, news, true)
  }
}
