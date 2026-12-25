import type { Cradle } from '../../features/acts/cradle'
import { RULES_VERSION, SAVE_FORMAT, isCurrentSave } from '../../save/format'
import { packSimState, unpackSimState, type SimState } from '../../save/packed'
import { gunzipBytes, gzipBytes } from '../../save/universeCodec'
import { UNPACKED_CAP } from './ready.constants'

/* A universe run to her first star beforehand: the simulation exactly as a save holds it, and the star. */
export interface Made {
  seed: number
  cradle: Cradle
  state: SimState
}

interface Head {
  format: number
  rules: number
  seed: number
  cradle: Cradle
}

const LENGTH_BYTES = 4

export async function packMade({ seed, cradle, state }: Made): Promise<Uint8Array> {
  const head = new TextEncoder().encode(JSON.stringify({ format: SAVE_FORMAT, rules: RULES_VERSION, seed, cradle } satisfies Head))
  const length = new Uint8Array(LENGTH_BYTES)
  new DataView(length.buffer).setUint32(0, head.byteLength, true)
  return gzipBytes(new Uint8Array(await new Blob([length, head, packSimState(state)]).arrayBuffer()))
}

/* Null for one that was made by other rules. */
export async function unpackMade(packed: Uint8Array): Promise<Made | null> {
  const bytes = await gunzipBytes(packed, UNPACKED_CAP)
  const end = LENGTH_BYTES + new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(LENGTH_BYTES, end))) as Head
  if (!isCurrentSave(head)) {
    return null
  }
  const state = await unpackSimState(new Blob([bytes.slice(end)]))
  return { seed: head.seed, cradle: head.cradle, state }
}
