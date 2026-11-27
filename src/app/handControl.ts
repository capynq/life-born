import type { Command } from '../engine/commands'
import type { HandPreview } from '../features/hand/preview'
import { HAND_MISS } from '../features/hand/types'
import type { HandPower } from '../systems/hand'
import { handBookOf } from '../systems/handRows'
import type { FrameData, ToWorker } from '../worker/protocol'
import type { HandPending } from './handEarn'

/* The page's hand (LB-8, powers design 1 and 5): what the card's hand row shows and sends. It owns the world it offers powers on, the sim's verdict for each power there (asked again every IDLE_REFRESH_MS so a dimmed button says why), the one open preview, the one command in flight and the budget. A command carries the newest preview's key: confirming asks once more and sends only when the outcome is the one on screen, since a shield's window slides as time runs. The sim's answer comes back in the frame's hand header (`last`): applied, or a miss whose reason is shown with a new preview asked at once. A reply whose seq is no longer awaited is dropped. */

export const HAND_KEYS = ['comet', 'shield', 'warmer', 'cooler'] as const
export type HandKey = (typeof HAND_KEYS)[number]

export const IDLE_REFRESH_MS = 1000
export const OPEN_REFRESH_MS = 500
export const LANDED_MS = 3500

export function powerOfKey(key: HandKey): { power: HandPower; dir: number } {
  return key === 'warmer' ? { power: 'climate', dir: 1 } : key === 'cooler' ? { power: 'climate', dir: -1 } : { power: key, dir: 0 }
}

export interface HandTargetRef {
  hostId: number
  sysId: number
  slot: number
}

export interface HandClientPort {
  command(command: Command): void
  handPreview(query: Omit<Extract<ToWorker, { type: 'handPreview' }>, 'type'>): void
}

export interface HandControlDeps {
  client: HandClientPort
  /* Weighted sparks earned (HandEarn). */
  earned(): number
}

export type HandStage = 'closed' | 'asking' | 'open' | 'confirming' | 'sending' | 'landed'

export interface HandOpen {
  key: HandKey
  preview: HandPreview | null
  /* Why the last try missed (a HAND_MISS code or a refusal), 0 for none: the row says the world changed and shows the new preview. */
  missed: number
}

type Purpose = 'idle' | 'open' | 'confirm'

interface Asked {
  purpose: Purpose
  key: HandKey
  target: string
}

interface Pending {
  seq: number
  cost: number
  key: HandKey
  target: string
}

const targetKeyOf = (t: HandTargetRef | null): string => (t === null ? '' : `${t.hostId}:${t.sysId}:${t.slot}`)

/* What the player saw and agreed to: the same verdict, cost and outcome, whatever the window's bins or the forecast's seconds now read. */
function outcomeOf(p: HandPreview): string {
  const s = p.shield
  return JSON.stringify([p.power, p.refusal, p.cost, p.before, p.after, p.comet, s === null ? null : [s.renew, s.boiling, s.sterilising, s.waterAtStake], p.civ, p.waits])
}

export class HandControl {
  private seq = 0
  private seeded = false
  private target: HandTargetRef | null = null
  private targetKey = ''
  private readonly asked = new Map<number, Asked>()
  private readonly newest = new Map<string, number>()
  private idle: Partial<Record<HandKey, HandPreview>> = {}
  private idleAt = Number.NEGATIVE_INFINITY
  private openAt = Number.NEGATIVE_INFINITY
  private opened: HandOpen | null = null
  private pending: Pending | null = null
  private landedAt = Number.NEGATIVE_INFINITY
  private landedTarget = ''
  private stageNow: HandStage = 'closed'
  private spentNow = 0
  private lastNow: readonly [number, number, number] = [0, 0, 0]

  constructor(private readonly d: HandControlDeps) {}

  get budget(): number {
    return Math.max(0, this.d.earned() - this.spentNow - (this.pending?.cost ?? 0))
  }

  get spent(): number {
    return this.spentNow
  }

  get last(): readonly [number, number, number] {
    return this.lastNow
  }

  get stage(): HandStage {
    return this.targetKey === '' ? 'closed' : this.pending !== null && this.pending.target === this.targetKey ? 'sending' : this.stageNow === 'landed' && this.landedTarget !== this.targetKey ? 'closed' : this.stageNow
  }

  get open(): HandOpen | null {
    return this.opened
  }

  /* A box is open under the hand row: a power's preview, or the note that it landed. */
  get previewShown(): boolean {
    const stage = this.stage
    return stage !== 'closed' && (this.opened !== null || stage === 'landed')
  }

  get current(): HandTargetRef | null {
    return this.target
  }

  verdictOf(key: HandKey): HandPreview | undefined {
    return this.idle[key]
  }

  /* The world the card offers powers on, or null; a new world closes the preview and asks every verdict again. */
  setTarget(target: HandTargetRef | null): void {
    const key = targetKeyOf(target)
    if (key === this.targetKey) {
      return
    }
    this.target = target
    this.targetKey = key
    this.idle = {}
    this.idleAt = Number.NEGATIVE_INFINITY
    this.opened = null
    if (this.stageNow !== 'landed' || this.landedTarget !== key) {
      this.stageNow = 'closed'
    }
  }

  /* Each new frame: the sim's spent and last answer, the command it settles, and the verdicts due again. */
  observe(frame: Pick<FrameData, 'hand'>, at: number): void {
    const book = handBookOf(frame.hand)
    this.spentNow = book.spent
    this.lastNow = book.last
    if (!this.seeded) {
      this.seeded = true
      this.seq = Math.max(this.seq, book.last[0], this.pending?.seq ?? 0)
    }
    const pending = this.pending
    if (pending !== null && book.last[0] === pending.seq) {
      this.pending = null
      this.settle(pending, book.last[1] === 1, book.last[2], at)
    } else if (pending !== null && book.last[0] > pending.seq) {
      this.pending = null
    }
    if (this.stageNow === 'landed' && at - this.landedAt >= LANDED_MS) {
      this.stageNow = 'closed'
    }
    this.refresh(at)
  }

  private settle(pending: Pending, ok: boolean, reason: number, at: number): void {
    this.idleAt = Number.NEGATIVE_INFINITY
    if (pending.target !== this.targetKey) {
      return
    }
    if (ok) {
      this.opened = null
      this.stageNow = 'landed'
      this.landedAt = at
      this.landedTarget = pending.target
      return
    }
    this.opened = { key: pending.key, preview: null, missed: reason }
    this.stageNow = 'asking'
    this.ask('open', pending.key)
  }

  private refresh(at: number): void {
    if (this.target === null) {
      return
    }
    if (at - this.idleAt >= IDLE_REFRESH_MS) {
      this.idleAt = at
      for (const key of HAND_KEYS) {
        this.ask('idle', key)
      }
    }
    if (this.opened !== null && this.stageNow === 'open' && at - this.openAt >= OPEN_REFRESH_MS) {
      this.openAt = at
      this.ask('open', this.opened.key)
    }
  }

  private ask(purpose: Purpose, key: HandKey): void {
    const t = this.target
    if (t === null) {
      return
    }
    const seq = ++this.seq
    this.asked.set(seq, { purpose, key, target: this.targetKey })
    this.newest.set(`${purpose}:${key}`, seq)
    const { power, dir } = powerOfKey(key)
    this.d.client.handPreview({ seq, power, hostId: t.hostId, sysId: t.sysId, slot: t.slot, moon: -1, arg: dir })
  }

  /* The worker's answer to a preview query. */
  receive(preview: HandPreview): void {
    const asked = this.asked.get(preview.seq)
    if (asked === undefined) {
      return
    }
    this.asked.delete(preview.seq)
    if (asked.target !== this.targetKey || this.newest.get(`${asked.purpose}:${asked.key}`) !== preview.seq) {
      return
    }
    if (asked.purpose === 'idle') {
      this.idle[asked.key] = preview
      return
    }
    const open = this.opened
    if (open === null || open.key !== asked.key) {
      return
    }
    if (asked.purpose === 'open') {
      if (this.stageNow === 'asking' || this.stageNow === 'open') {
        this.opened = { ...open, preview }
        this.stageNow = 'open'
      }
      return
    }
    if (this.stageNow !== 'confirming') {
      return
    }
    if (open.preview !== null && preview.refusal === 0 && outcomeOf(preview) === outcomeOf(open.preview) && preview.cost <= this.budget) {
      this.send(asked.key, preview)
    } else {
      this.opened = { key: asked.key, preview, missed: preview.refusal !== 0 ? preview.refusal : open.preview === null || outcomeOf(preview) === outcomeOf(open.preview) ? 0 : HAND_MISS.changed }
      this.stageNow = 'open'
    }
  }

  private send(key: HandKey, preview: HandPreview): void {
    const t = this.target
    if (t === null) {
      return
    }
    const seq = ++this.seq
    const { power, dir } = powerOfKey(key)
    const arg = power === 'shield' ? (preview.shield?.fromBin ?? 0) : dir
    this.pending = { seq, cost: preview.cost, key, target: this.targetKey }
    this.stageNow = 'sending'
    this.d.client.command({ type: 'hand', seq, power, hostId: t.hostId, sysId: t.sysId, slot: t.slot, moon: -1, arg, expect: [...preview.key] })
  }

  /* The command in flight, for the saved page state; null while none is. */
  pendingState(): HandPending | null {
    const p = this.pending
    return p === null ? null : { seq: p.seq, cost: p.cost, key: p.key, target: p.target }
  }

  /* After a reload: the saved command still in the sim's queue (handRestored checks it is there) holds its cost off the budget until its answer, or a later one, arrives. */
  restorePending(saved: HandPending | undefined): void {
    if (saved === undefined || this.pending !== null || !(HAND_KEYS as readonly string[]).includes(saved.key)) {
      return
    }
    this.pending = { seq: saved.seq, cost: saved.cost, key: saved.key as HandKey, target: saved.target }
  }

  /* A power button: opens its preview (the last verdict at once, a fresh one asked), or closes it when it is the one open. */
  press(key: HandKey): void {
    if (this.target === null || this.pending !== null || this.stageNow === 'confirming') {
      return
    }
    if (this.opened?.key === key) {
      this.cancel()
      return
    }
    const known = this.idle[key] ?? null
    this.opened = { key, preview: known, missed: 0 }
    this.stageNow = known === null ? 'asking' : 'open'
    this.openAt = Number.NEGATIVE_INFINITY
    this.ask('open', key)
  }

  /* Do it: affordable and not refused, it asks once more and sends on the same outcome. */
  confirm(): boolean {
    const open = this.opened
    if (this.stageNow !== 'open' || open === null || open.preview === null || open.preview.refusal !== 0 || open.preview.cost > this.budget) {
      return false
    }
    this.stageNow = 'confirming'
    this.ask('confirm', open.key)
    return true
  }

  /* Esc (LB-130): the box goes, whatever it shows. Before the command leaves the page this is Cancel; once it is sent it stays in the sim's queue, the buttons wait for it and its answer still comes back. */
  dismiss(): void {
    this.opened = null
    if (this.pending === null) {
      this.stageNow = 'closed'
    }
  }

  /* Closes the preview. While Do it is still asking its last check (confirming) nothing has left the page, so it withdraws; once the command is sent it is in the sim's queue and waits for the clock. */
  cancel(): void {
    if (this.pending !== null) {
      return
    }
    this.opened = null
    this.stageNow = 'closed'
  }
}
