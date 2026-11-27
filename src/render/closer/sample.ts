import { sampleSite } from './ground'
import { CAUSE, FAMILY, type CloserCity } from './types'

/* Synthetic city records for the contact sheets and the pins: a typical town of each era (the model's median sizes at the close of the era, temperate seeds) on one fixed site per family, so a cell differs from its neighbour only in what the sheet varies. */
export const SAMPLE_SIZE = [0.004, 0.03, 0.15, 0.45, 8, 35, 95, 160]

export function sampleCity(family: number, era: number, purpose: number, extra: Partial<CloserCity> = {}): CloserCity {
  const kind = family === FAMILY.tidewright ? 'shelf' : family === FAMILY.deepglow ? 'inland' : 'coast'
  const dead = extra.cause !== undefined && extra.cause !== CAUSE.none
  return {
    seed: 0x5eed + family * 977,
    family,
    gravity: 1,
    hue: 0,
    purpose,
    origin: purpose,
    capital: purpose === 0,
    size: dead ? 0 : SAMPLE_SIZE[era],
    peak: SAMPLE_SIZE[era],
    eraFounded: Math.min(era, 1),
    eraNow: era,
    fallEra: -1,
    cause: CAUSE.none,
    ruinAge: 0,
    damage: 0,
    blight: 0,
    under: null,
    site: sampleSite(0x51 + family, kind),
    ...extra,
  }
}
