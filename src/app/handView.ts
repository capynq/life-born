import { HAND } from '../config'
import type { HandPreview } from '../features/hand/preview'
import type { LifeRow } from '../features/life/frame'
import { BIN_S, climateStep, effectivePlanet, isWetNow, TRAIT_SLOTS, withClimateStep } from '../systems/bombardment'
import { planetStateFor } from '../systems/classify'
import { HAND_REFUSAL } from '../systems/hand'
import type { HostHand } from '../systems/handRows'
import type { PlanetClass, PlanetSpec, StarLight } from '../systems/types'
import { PLANET_CLASS_LABEL } from '../ui/describePlanet'
import { RUNG_ICON, type CardIcon } from '../ui/cardIcons'
import type { HandBarView, HandButtonView, HandChip, HandPic, HandPreviewView } from '../ui/handBar'
import { BECOMES_HABITABLE, civLine, cometLine, forecastLine, tempLine, NOT_ENOUGH_SPARKS, POWER_TIP, refusalLine, SHIELDED_COMET, shieldLine, STATE_LINE, STOPS_HABITABLE, waitsLine, WATER_AT_STAKE } from '../ui/handText'
import { formatYearsShort, yearsOf } from '../ui/timeScale'
import { RUNG_TIP, tempSpot } from '../ui/worldFacts'
import { HAND_KEYS, powerOfKey, type HandKey, type HandOpen, type HandStage } from './handControl'

/* The hand row's view (LB-8 page) from HandControl's state and the world as the frame has it: each power's cost and why it is dimmed, the marks of what your hand did here, and the open preview as pictures first (the world before and after, the warmth moving, the ladder step before and after, the shield's span, the comet that falls), with a line only where a picture cannot say it. */

export interface HandWorldFacts {
  planet: PlanetSpec
  traits: number
  climate: number
  light: StarLight
  life: LifeRow | undefined
  hand: HostHand | undefined
  /* The frame's game time: the shield's bins left are counted from it. */
  time: number
}

export interface HandNames {
  civTitle(civ: number): string
  civEmblem(civ: number): string
  seatName(sysId: number, slot: number): string
}

export interface HandStateView {
  budget: number
  stage: HandStage
  open: HandOpen | null
  paused: boolean
  verdictOf(key: HandKey): HandPreview | undefined
}

const COST: Readonly<Record<HandKey, number>> = { comet: HAND.cost.delivery, shield: HAND.cost.shield, warmer: HAND.cost.climate, cooler: HAND.cost.climate }
const NO_POWER: ReadonlySet<number> = new Set([HAND_REFUSAL.notYet, HAND_REFUSAL.noTarget, HAND_REFUSAL.gone])
const CLIMATE_TIP = ['two steps cooler', 'one step cooler', '', 'one step warmer', 'two steps warmer']
const WAIT_PAUSED = 'Your hand waits: the last power lands when time runs (Space)'
const WAIT_SENDING = 'Your hand waits for the last power to land'
const span = (gameSeconds: number): string => formatYearsShort(yearsOf(gameSeconds))
const classOf = (cls: string | null): PlanetClass | null => (cls === null ? null : (cls as PlanetClass))
const labelOf = (cls: string | null): string => (cls === null ? 'Gone' : PLANET_CLASS_LABEL[cls as PlanetClass] ?? cls)

function globes(p: HandPreview): HandPic[] {
  return [{ kind: 'globe', cls: classOf(p.before.cls), tip: `Now: ${labelOf(p.before.cls)}` }, { kind: 'arrow' }, { kind: 'globe', cls: classOf(p.after.cls), tip: `After: ${labelOf(p.after.cls)}` }]
}

/* No row on a world the hand cannot touch: the comet's verdict has not come yet, or every power answers that this kind of world takes none. */
export function rowShown(s: Pick<HandStateView, 'verdictOf'>): boolean {
  const comet = s.verdictOf('comet')
  if (comet === undefined) {
    return false
  }
  return HAND_KEYS.some((key) => {
    const v = s.verdictOf(key)
    return v !== undefined && !NO_POWER.has(v.refusal)
  })
}

const busyOf = (s: Pick<HandStateView, 'stage'>): boolean => s.stage === 'sending' || s.stage === 'confirming'

function buttonOf(s: HandStateView, key: HandKey): HandButtonView {
  const v = s.verdictOf(key)
  const cost = v !== undefined && v.refusal === 0 ? v.cost : COST[key]
  const refused = v === undefined || v.refusal !== 0
  const poor = !refused && cost > s.budget
  const waiting = busyOf(s)
  const tip = waiting ? (s.paused ? WAIT_PAUSED : WAIT_SENDING) : v === undefined ? POWER_TIP[key] : refused ? refusalLine(v.refusal) : poor ? `${NOT_ENOUGH_SPARKS}. ${POWER_TIP[key]}` : POWER_TIP[key]
  return { key, cost, off: refused || poor, waiting, tip, open: s.open?.key === key }
}

const liveShield = (w: HandWorldFacts): HostHand['shields'][number] | undefined => w.hand?.shields.find((row) => row.slot === w.planet.index && row.untilBin > Math.floor(w.time / BIN_S))

/* What your hand already did to this world, as small marks; empty for an untouched world. `noting` while the card's change note tells of an impact: the water and air marks wait until it ends, so the card says it once. */
export function chipsOf(w: HandWorldFacts, noting = false): HandChip[] {
  const chips: HandChip[] = []
  const s = w.planet.index
  const shield = liveShield(w)
  if (shield !== undefined) {
    const left = span((shield.untilBin - Math.max(shield.fromBin, Math.floor(w.time / BIN_S))) * BIN_S)
    const turned = shield.blocked > 0 ? `; it turned away ${shield.blocked} ${shield.blocked === 1 ? 'impact' : 'impacts'}` : ''
    chips.push({ icon: 'shield', text: left, tip: `Shielded by your hand: ${left} left${turned}` })
  }
  const k = s < TRAIT_SLOTS ? climateStep(w.climate, s) : 0
  if (k !== 0) {
    chips.push({ icon: k > 0 ? 'warmer' : 'cooler', text: `${Math.abs(k)} of ${HAND.climateSteps}`, tip: `Climate nudged ${CLIMATE_TIP[k + HAND.climateSteps]} by your hand` })
  }
  const comet = w.hand?.comet ?? 0
  if (!noting && ((comet >>> s) & 1) !== 0 && isWetNow(w.planet, w.traits)) {
    chips.push({ icon: 'water', text: '', tip: 'Oceans from your comet' })
  }
  if (!noting && ((comet >>> (2 * TRAIT_SLOTS + s)) & 1) !== 0) {
    chips.push({ icon: 'air', text: '', tip: 'Air from your comet' })
  }
  const struck = w.hand?.struck ?? -1
  if (struck >= 0 && struck % 16 === s) {
    const ago = w.time - Math.floor(struck / 16) * BIN_S
    chips.push({ icon: 'comet', text: '', tip: ago < BIN_S ? 'Your comet struck just now' : `Your comet struck ${span(ago)} ago` })
  }
  return chips
}

/* The world after a power as the page reads it, from the same pure rules the sim uses: the delivered water or air in its traits, or the climate word one step on. */
export function afterPlanetOf(w: HandWorldFacts, key: HandKey, cometKind: string | null): PlanetSpec {
  const s = w.planet.index
  if (key === 'warmer' || key === 'cooler') {
    const next = withClimateStep(w.climate, s, climateStep(w.climate, s) + powerOfKey(key).dir)
    return effectivePlanet(w.planet, w.traits, next)
  }
  if (key === 'comet' && cometKind === 'water') {
    return effectivePlanet(w.planet, (w.traits ^ (1 << s)) & ~(1 << (TRAIT_SLOTS + s)), w.climate)
  }
  if (key === 'comet' && cometKind === 'air') {
    return effectivePlanet(w.planet, w.traits & ~(1 << (TRAIT_SLOTS + s)), w.climate)
  }
  return effectivePlanet(w.planet, w.traits, w.climate)
}

function rungPic(rung: number, tip: string): HandPic {
  return rung >= 1 ? { kind: 'icon', icon: RUNG_ICON[rung] ?? 'microbes', tip } : { kind: 'icon', icon: 'microbes', dim: true, tip }
}

function cometPics(w: HandWorldFacts, p: HandPreview, pics: HandPic[], lines: string[]): void {
  const c = p.comet
  if (c === null) {
    return
  }
  pics.push({ kind: 'icon', icon: 'comet', tip: 'A comet falls on it at once' })
  if (c.kind === 'reset' || c.kind === 'redraw') {
    const from = c.kind === 'reset' ? c.fallFrom : (w.life?.rung ?? 1)
    const to = c.kind === 'reset' ? c.fallTo : from
    pics.push(rungPic(from, `Now: ${RUNG_TIP[from] ?? 'life'}`), { kind: 'arrow' }, rungPic(to, to >= 1 ? `After: ${RUNG_TIP[to]}` : 'After: no life'), { kind: 'icon', icon: 'hand', tip: 'Set back by your hand' })
  } else {
    pics.push(...globes(p))
    const gain: CardIcon = c.kind === 'water' ? 'water' : c.kind === 'air' ? 'air' : 'microbes'
    pics.push({ kind: 'icon', icon: gain, tip: cometLine(c.kind, c.fallTo) })
    if (c.kind === 'water' && p.after.mode !== 0 && p.before.mode === 0) {
      lines.push(BECOMES_HABITABLE)
    }
  }
  lines.push(cometLine(c.kind, c.fallTo))
  if (liveShield(w) !== undefined) {
    lines.push(SHIELDED_COMET)
  }
}

function shieldPics(p: HandPreview, pics: HandPic[], lines: string[]): void {
  const s = p.shield
  if (s === null) {
    return
  }
  const held = span((s.untilBin - s.fromBin) * BIN_S)
  pics.push({ kind: 'text', icon: 'shield', text: held, tip: `A shield holds for ${held}` })
  const n = s.boiling + s.sterilising
  if (n > 0) {
    pics.push({ kind: 'text', icon: 'impact', text: `×${n}`, tip: shieldLine(n) })
  }
  lines.push(shieldLine(n))
  if (s.waterAtStake) {
    lines.push(WATER_AT_STAKE)
  }
}

function climatePics(w: HandWorldFacts, key: HandKey, p: HandPreview, pics: HandPic[], lines: string[]): void {
  const before = planetStateFor(effectivePlanet(w.planet, w.traits, w.climate), w.light)
  const after = planetStateFor(afterPlanetOf(w, key, null), w.light)
  if (p.before.cls !== p.after.cls) {
    pics.push(...globes(p))
  }
  pics.push({ kind: 'icon', icon: key === 'warmer' ? 'warmer' : 'cooler', tip: key === 'warmer' ? 'One step warmer, for good' : 'One step cooler, for good' })
  pics.push({ kind: 'temp', from: tempSpot(before.tempK), to: tempSpot(after.tempK), tip: `Warmth ${Math.round(before.tempK)} K now, ${Math.round(after.tempK)} K after` })
  lines.push(tempLine(before.tempK, after.tempK))
  if (p.before.mode === 0 && p.after.mode !== 0) {
    lines.push(BECOMES_HABITABLE)
  } else if (p.before.mode !== 0 && p.after.mode === 0) {
    lines.push(STOPS_HABITABLE)
  } else if (p.before.mode !== 0) {
    const delta = p.forecast[1] - p.forecast[0]
    if (Math.abs(delta) >= BIN_S) {
      lines.push(forecastLine(span(Math.abs(delta)), delta > 0))
    }
  }
}

function stateLine(s: HandStateView, open: HandOpen): string {
  if (s.stage === 'sending' || s.stage === 'confirming') {
    return s.paused ? STATE_LINE.paused : STATE_LINE.sending
  }
  if (s.stage === 'asking') {
    return STATE_LINE.asking
  }
  return open.missed !== 0 ? refusalLine(open.missed) : ''
}

export function previewOf(s: HandStateView, w: HandWorldFacts, names: HandNames): HandPreviewView | null {
  if (s.stage === 'landed') {
    return { key: 'comet', pics: [], lines: [], civ: null, cost: 0, can: false, reason: '', state: STATE_LINE.landed, busy: true, cancel: false, keep: true }
  }
  const open = s.open
  if (open === null) {
    return null
  }
  const p = open.preview
  const busy = busyOf(s)
  const cancel = s.stage !== 'sending'
  const state = stateLine(s, open)
  if (p === null) {
    return { key: open.key, pics: [], lines: [], civ: null, cost: 0, can: false, reason: '', state, busy: true, cancel }
  }
  const pics: HandPic[] = []
  const lines: string[] = []
  let civ: HandPreviewView['civ'] = null
  if (p.refusal !== 0) {
    lines.push(refusalLine(p.refusal))
  } else if (open.key === 'comet') {
    cometPics(w, p, pics, lines)
  } else if (open.key === 'shield') {
    shieldPics(p, pics, lines)
  } else {
    climatePics(w, open.key, p, pics, lines)
  }
  if (p.refusal === 0 && p.civ !== null) {
    lines.unshift(civLine(names.civTitle(p.civ.civ), p.civ.branch, p.civ.crisis, p.civ.seatSys >= 0 ? names.seatName(p.civ.seatSys, p.civ.seatSlot) : ''))
    civ = { emblem: names.civEmblem(p.civ.civ) }
  }
  if (p.refusal === 0 && p.waits >= 0) {
    lines.push(waitsLine(names.civTitle(p.waits)))
  }
  const poor = p.cost > s.budget
  const can = p.refusal === 0 && !poor && s.stage === 'open'
  return { key: open.key, pics, lines: lines.filter((line) => line !== ''), civ, cost: p.refusal === 0 ? p.cost : 0, can, reason: p.refusal !== 0 ? refusalLine(p.refusal) : poor ? NOT_ENOUGH_SPARKS : '', state, busy, cancel }
}

export function barViewOf(s: HandStateView, w: HandWorldFacts, names: HandNames, noting = false): HandBarView | null {
  if (!rowShown(s)) {
    return null
  }
  return { budget: s.budget, buttons: HAND_KEYS.map((key) => buttonOf(s, key)), chips: chipsOf(w, noting), preview: previewOf(s, w, names) }
}
