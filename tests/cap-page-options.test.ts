import { describe, expect, test } from 'bun:test'
import { SMBH_FEATURE_ID } from '../src/features/blackHoleJets'
import { STAR_GROWTH_ID } from '../src/features/accretion'
import { STELLAR } from '../src/config'
import { ENVELOPE_ESCAPES_ID } from '../src/features/stellarEvolution'
import { parseBirthMass, parseEnvelope } from '../src/ui/params'
import { initMessage } from '../src/worker/client'
import { SimHost } from '../src/worker/simHost'

describe('cap page parameters', () => {
  test('birthmass is on at 1 and forced off at 0, and unset otherwise', () => {
    expect(parseBirthMass('?birthmass=1')).toBe(true)
    expect(parseBirthMass('?birthmass=0')).toBe(false)
    expect(parseBirthMass('?seed=3')).toBeUndefined()
  })

  test('envelope is on at 1 and forced off at 0, and unset otherwise', () => {
    expect(parseEnvelope('?envelope=1')).toBe(true)
    expect(parseEnvelope('?envelope=0')).toBe(false)
    expect(parseEnvelope('?seed=3')).toBeUndefined()
  })

  test('the envelope switch reaches the worker and the region, and ?envelope=0 restores the fallback', () => {
    const search = '?envelope=0'
    const off = initMessage(7, { envelopeEscapes: parseEnvelope(search) })
    expect(off.envelopeEscapes).toBe(false)
    const host = new SimHost({ seed: off.seed, threads: 0, envelopeEscapes: off.envelopeEscapes })
    expect(host.region.featureState[ENVELOPE_ESCAPES_ID]).toBe(false)
    const dflt = initMessage(7, { envelopeEscapes: parseEnvelope('?seed=7') })
    expect(dflt.envelopeEscapes).toBeUndefined()
    const plain = new SimHost({ seed: dflt.seed, threads: 0, envelopeEscapes: dflt.envelopeEscapes })
    expect(plain.region.featureState[ENVELOPE_ESCAPES_ID]).toBe(STELLAR.envelopeEscapes)
  })

  test('birthmass reaches the init message the worker receives, and an unset one leaves the field undefined', () => {
    expect(initMessage(7, { keepBirthMass: parseBirthMass('?birthmass=1') }).keepBirthMass).toBe(true)
    expect(initMessage(7, { keepBirthMass: parseBirthMass('?seed=7') }).keepBirthMass).toBeUndefined()
  })

  test('the options a worker hands to simHost install the cap and keep or drop birth mass', () => {
    const on = initMessage(7, { keepBirthMass: parseBirthMass('?birthmass=1') })
    const host = new SimHost({ seed: on.seed, threads: 0, keepBirthMass: on.keepBirthMass })
    expect(host.region.installed).toContain(SMBH_FEATURE_ID)
    expect(Object.hasOwn(host.region.featureState, STAR_GROWTH_ID)).toBe(true)
    const off = initMessage(7, { keepBirthMass: parseBirthMass('?birthmass=0') })
    expect(off.keepBirthMass).toBe(false)
    const plain = new SimHost({ seed: off.seed, threads: 0, keepBirthMass: off.keepBirthMass })
    expect(plain.region.installed).toContain(SMBH_FEATURE_ID)
    expect(Object.hasOwn(plain.region.featureState, STAR_GROWTH_ID)).toBe(false)
  })
})
