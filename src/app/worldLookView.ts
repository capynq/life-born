import type { PastCounts } from '../render/worldPast'
import { SNAP } from '../systems/world/config'
import type { Snapshot } from '../systems/world/types'
import { iconUrl } from '../ui/civIcons'
import type { LookBackView } from '../ui/lookBackPanel'
import { eraIconUrl, eraName, worldEventUrl } from '../ui/worldIcons'
import { bandText, sinceText } from './worldTimeText'

/* What the look-back window shows for one of a people's snapshots (LB-124 W4b, LB-132 slice B): the era's picture and name, the years it covers, its counts, and one chip per snapshot to step through. `epoch` is the year the years count from and `after` the words that name it ("after the first farms" for the people the strip is on, "after their minds" for an earlier people). `who` names an earlier people (empty for the current one): the head line says whose era it is. */
export interface LookViewInput {
  snaps: readonly Snapshot[]
  index: number
  until: number
  epoch: number
  after: string
  counts: PastCounts
  who: string
  whoTip: string
  whoEmblem: string
  /* The people lives on elsewhere: its last picture here is the end of its place, not of the people. */
  away?: boolean
}

const SNAP_WORD: Readonly<Record<number, string>> = { [SNAP.key]: 'A look', [SNAP.fall]: 'The Fall', [SNAP.end]: 'The end', [SNAP.land]: 'The land changed' }

export function lookViewOf(i: LookViewInput): LookBackView {
  const snap = i.snaps[i.index]
  const when = (year: number): string => `${sinceText(year - i.epoch)} ${i.after}`
  return {
    eraIcon: eraIconUrl(snap.era),
    eraTip: `${eraName(snap.era)}${snap.kind === SNAP.era ? '' : ` · ${SNAP_WORD[snap.kind] ?? ''}`}`,
    band: bandText(snap.year - i.epoch, i.until - i.epoch),
    bandTip: i.until > snap.year ? `From ${sinceText(snap.year - i.epoch)} to ${sinceText(i.until - i.epoch)} ${i.after}` : when(snap.year),
    who: i.who,
    whoTip: i.whoTip,
    whoEmblem: i.whoEmblem,
    ...i.counts,
    chips: i.snaps.map((s, k) => ({ key: String(k), icon: s.kind === SNAP.key ? '' : s.kind === SNAP.fall ? worldEventUrl('fall') : s.kind === SNAP.end ? iconUrl('ended') : s.kind === SNAP.land ? worldEventUrl('land') : eraIconUrl(s.era), tip: `${s.kind === SNAP.era ? eraName(s.era) : s.kind === SNAP.end && i.away === true ? 'The end here' : (SNAP_WORD[s.kind] ?? '')} · ${when(s.year)}`, on: k === i.index })),
  }
}
