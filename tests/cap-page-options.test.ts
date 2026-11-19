import { afterEach, describe, expect, test } from 'bun:test'
import { SMBH } from '../src/config'
import { SMBH_FEATURE_ID } from '../src/features/blackHoleJets'
import { STAR_GROWTH_ID } from '../src/features/accretion'
import { STELLAR } from '../src/config'
import { ENVELOPE_ESCAPES_ID } from '../src/features/stellarEvolution'
import { parseBhRule, parseBirthMass, parseEnvelope, parseSmbh } from '../src/ui/params'
import { initMessage } from '../src/worker/client'
import { SimHost } from '../src/worker/simHost'

const savedRule = SMBH.fullRule

afterEach(() => {
  Object.assign(SMBH, { fullRule: savedRule })
})

describe('cap page parameters', () => {
  test('smbh is on at 1 and forced off at 0, and unset otherwise', () => {
    expect(parseSmbh('?smbh=1')).toBe(true)
    expect(parseSmbh('?smbh=0')).toBe(false)
    expect(parseSmbh('?seed=3')).toBeUndefined()
  })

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

  test('bhrule accepts only vent or decline', () => {
    expect(parseBhRule('?bhrule=vent')).toBe('vent')
    expect(parseBhRule('?bhrule=decline')).toBe('decline')
    expect(parseBhRule('?bhrule=burn')).toBeUndefined()
    expect(parseBhRule('?seed=3')).toBeUndefined()
  })

  test('each of birthmass, smbh and bhrule reaches the init message the worker receives', () => {
    const search = '?birthmass=1&smbh=1&bhrule=decline'
    const init = initMessage(7, { smbh: parseSmbh(search), keepBirthMass: parseBirthMass(search), bhRule: parseBhRule(search) })
    expect(init.keepBirthMass).toBe(true)
    expect(init.smbh).toBe(true)
    expect(init.bhRule).toBe('decline')
  })

  test('an unset parameter leaves the init message field undefined so the config default applies', () => {
    const init = initMessage(7, { smbh: parseSmbh('?seed=7'), keepBirthMass: parseBirthMass('?seed=7'), bhRule: parseBhRule('?seed=7') })
    expect(init.smbh).toBeUndefined()
    expect(init.keepBirthMass).toBeUndefined()
    expect(init.bhRule).toBeUndefined()
  })

  test('the options a worker hands to simHost install the cap and keep birth mass', () => {
    const on = initMessage(7, { smbh: parseSmbh('?smbh=1'), keepBirthMass: parseBirthMass('?birthmass=1'), bhRule: parseBhRule('?bhrule=decline') })
    const host = new SimHost({ seed: on.seed, threads: 0, cosmos: false, smbh: on.smbh, keepBirthMass: on.keepBirthMass, bhRule: on.bhRule })
    expect(host.region.installed).toContain(SMBH_FEATURE_ID)
    expect(Object.hasOwn(host.region.featureState, STAR_GROWTH_ID)).toBe(true)
    expect(SMBH.fullRule).toBe('decline')
    const off = initMessage(7, { smbh: parseSmbh('?smbh=0'), keepBirthMass: parseBirthMass('?birthmass=0') })
    expect(off.smbh).toBe(false)
    expect(off.keepBirthMass).toBe(false)
    const plain = new SimHost({ seed: off.seed, threads: 0, cosmos: false, smbh: off.smbh, keepBirthMass: off.keepBirthMass })
    expect(plain.region.installed).not.toContain(SMBH_FEATURE_ID)
    expect(Object.hasOwn(plain.region.featureState, STAR_GROWTH_ID)).toBe(false)
  })
})
