import { describe, expect, test } from 'bun:test'
import { SMBH_FEATURE_ID } from '../src/features/blackHoleJets'
import { initMessage } from '../src/worker/client'
import { SimHost } from '../src/worker/simHost'

describe('cap page parameters', () => {
  test('the options a worker hands to simHost install the cap', () => {
    const init = initMessage(7, {})
    const host = new SimHost({ seed: init.seed, threads: 0 })
    expect(host.region.installed).toContain(SMBH_FEATURE_ID)
  })
})
