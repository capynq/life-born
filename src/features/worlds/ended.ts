import { compactWorld } from '../../systems/world/compact'
import { ruinShown } from '../../systems/world/ruins'
import { dropRecords, finished, liveOf, recordIdOf, touchRecord, touchWorlds } from './state'
import { ENDED_WORLDS_KEPT, type WorldRecord, type WorldsState } from './types'

/* The records that hold a world's history in time order: the head is the newest (nothing points at it), then each `prev` (a record id) back to the first people. */
function chainOf(head: WorldRecord, byId: ReadonlyMap<number, WorldRecord>): WorldRecord[] {
  const chain: WorldRecord[] = []
  for (let record: WorldRecord | undefined = head; record !== undefined; record = record.prev === undefined ? undefined : byId.get(record.prev)) {
    chain.push(record)
  }
  return chain
}

/* Ended worlds past `kept` go, a whole chain at a time. A chain is the records one world holds (each people's record points at the one before it), and the chain whose head is a living world is never dropped. The rest go oldest head first (by the head's ended row year, then its civ id: both from the script, so every schedule drops the same ones) until the ended records number at most `kept` (ENDED_WORLDS_KEPT); a chain is never cut, so no kept record points to a dropped one. Chains kept for a living head may hold the count above the cap. Returns the records left that are not ended. */
export function trimEnded(state: WorldsState, kept = ENDED_WORLDS_KEPT): number {
  const live = liveOf(state)
  let ended = 0
  for (const record of state.records) {
    ended += record.ended >= 0 ? 1 : 0
  }
  if (ended <= kept || live.trimmed === ended) {
    return state.records.length - ended
  }
  const byId = new Map(state.records.map((record) => [recordIdOf(record), record]))
  const pointed = new Set<number>()
  for (const record of state.records) {
    if (record.prev !== undefined) {
      pointed.add(record.prev)
    }
  }
  const heads = state.records.filter((record) => record.ended >= 0 && !pointed.has(recordIdOf(record))).sort((a, b) => a.ended - b.ended || recordIdOf(a) - recordIdOf(b))
  const gone = new Set<WorldRecord>()
  for (const head of heads) {
    if (ended <= kept) {
      break
    }
    for (const record of chainOf(head, byId)) {
      gone.add(record)
      ended--
    }
  }
  if (gone.size > 0) {
    dropRecords(state, (record) => !gone.has(record))
  }
  live.trimmed = ended
  return state.records.length - ended
}

/* An ended world whose last ruin has faded (the civ year is a million years past its ending) and that has ticked through its ending is cut down to its log and pictures, in the sim's own pass and at every catch-up, never on view. It is a function of the record and the civ year alone, so a digest or a save taken at any step sees the same records compacted. */
export function compactEnded(state: WorldsState, civYear: number): void {
  for (const record of state.records) {
    if (record.ended >= 0 && record.compact !== true && !ruinShown(record.ended, civYear) && finished(record)) {
      compactWorld(record.world)
      record.compact = true
      touchRecord(record)
      touchWorlds(state)
    }
  }
}
