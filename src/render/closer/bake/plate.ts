import type { CloserFrame } from '../frame'
import { VENTS } from '../life/life.constants'
import { TONES } from '../light/lut'

/* A town's picture as the page shows it: per pixel the number of its lit tone (light/lut.ts) and the row of ground it stands on, the table that turns tones into colours, and the windows in the order their lamps go on. Its arrays go to and fro between the page and the baker, so no picture is ever made anew. */
export interface Plate {
  frame: CloserFrame
  tones: Uint16Array<ArrayBuffer>
  rows: Int16Array<ArrayBuffer>
  /* Clear light first, then the same in a cloud's shadow. */
  lut: Uint32Array<ArrayBuffer>
  /* The windows, first to last by the turn (0 to NEVER) at which their lamps go on, and the tone each has when lit. */
  panes: Int32Array<ArrayBuffer>
  turns: Uint16Array<ArrayBuffer>
  lit: Uint16Array<ArrayBuffer>
  paneCount: number
  /* Chimneys that smoke: three numbers to each, its pixel across and down and its kind (life/life.constants.ts VENT). */
  vents: Int16Array<ArrayBuffer>
  ventCount: number
  /* How far the lamps of the hour are lit. */
  lamps: number
}

export const PANES = 24000

export function makePlate(frame: CloserFrame): Plate {
  const n = frame.w * frame.h
  return { frame, tones: new Uint16Array(n), rows: new Int16Array(n), lut: new Uint32Array(TONES * 2), panes: new Int32Array(PANES), turns: new Uint16Array(PANES), lit: new Uint16Array(PANES), paneCount: 0, vents: new Int16Array(VENTS * 3), ventCount: 0, lamps: 0 }
}

/* The buffers that go over with a plate. */
export const cargoOf = (p: Plate): ArrayBuffer[] => [p.tones.buffer, p.rows.buffer, p.lut.buffer, p.panes.buffer, p.turns.buffer, p.lit.buffer, p.vents.buffer]
