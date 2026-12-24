import type { Snapshot } from '../engine/snapshot'
import type { HostSaveState, TakenSave, WorkerSave } from '../worker/protocol'
import type { SaveRecord, StoredRecord } from './format'
import { CodecError, decodeTree, encodeTree, newEncodeContext, sectionsOk } from './universeCodec'

/* The simulation's half of a save is one Blob from the worker to the store: the header's length, a JSON header and the typed columns behind it. The page neither reads nor copies what it only hands on. */

export interface SimState {
  snapshot: Snapshot
  host: HostSaveState
}

const LENGTH_BYTES = 4

export function packSimState({ snapshot, host }: SimState): Blob {
  const ctx = newEncodeContext()
  const body = encodeTree({ snapshot, host }, ctx)
  const header = new TextEncoder().encode(JSON.stringify({ body, sections: ctx.table }))
  const length = new Uint8Array(LENGTH_BYTES)
  new DataView(length.buffer).setUint32(0, header.byteLength, true)
  return new Blob([length, header, ...(ctx.chunks as Uint8Array<ArrayBuffer>[])])
}

export async function unpackSimState(packed: Blob): Promise<SimState> {
  const bytes = new Uint8Array(await packed.arrayBuffer())
  const end = LENGTH_BYTES + new DataView(bytes.buffer).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(LENGTH_BYTES, end))) as { body: unknown; sections: unknown }
  if (!sectionsOk(header.sections, bytes.byteLength - end)) {
    throw new CodecError('the columns of a save do not fit its bytes')
  }
  return decodeTree(header.body, header.sections, bytes.subarray(end)) as SimState
}

export function packSave({ snapshot, host, ...clock }: TakenSave): WorkerSave {
  return { ...clock, packed: packSimState({ snapshot, host }) }
}

export function packRecord({ snapshot, host, ...rest }: SaveRecord): StoredRecord {
  return { ...rest, packed: packSimState({ snapshot, host }) }
}

export async function openRecord({ packed, ...rest }: StoredRecord): Promise<SaveRecord> {
  return { ...rest, ...(await unpackSimState(packed)) }
}
