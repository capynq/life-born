import { wireOf } from '../speedLadder'
import type { SimClient } from '../worker/client'
import type { SpeedControl } from '../ui/speed'

export interface PaceDeps {
  client: Pick<SimClient, 'setSpeed' | 'setPace'>
  speed: Pick<SpeedControl, 'speed'>
  /* A rate in game-s per wall second the clock may not exceed, or null; the pick comes back when it returns null. An open ask is held by the worker's own ceiling (LB-9 C5); LB-128 attaches the hold for the civilisation you look at. */
  hold(): number | null
  /* True while a player watches (the page is visible and no autopilot runs): the worker holds at an ask and caps the rate only then. LB-9 C5 computes it; absent means false. */
  player?(): boolean
  /* A resume that saved a selection keeps the worker at rest until the hold has decided (ResumeGate). */
  gate?: { closed(held: boolean, scale: number): boolean }
}

/* The one sender of `setSpeed` and `setPace`. The player's pick is a rate (`SpeedControl.speed`); this turns it, or an ask's hold if lower, into the worker's speed and scale. Nothing slow goes out before the bang: a step is 25.7 h of wall time at 1 yr/s and the bang is a step-keyed command. */
export class PaceControl {
  private banged = false
  private held: number | null = null
  private scaleSent = 1
  private playerSent = false
  private commanded = 0
  private rested = false
  private readonly synced: (() => void)[] = []
  private about: () => { civ: number } | null = () => null

  constructor(private readonly deps: PaceDeps) {}

  /* LB-128: the hold for the civilisation looked at, handed over once the civ page exists. */
  attachHold(hold: () => number | null, about: () => { civ: number } | null): void {
    this.deps.hold = hold
    this.about = about
  }

  /* The civ the hold is for, while it holds. */
  get holdFor(): number | null {
    return this.holding === null ? null : (this.about()?.civ ?? null)
  }

  /* Called after every send, so the dock shows a pick on the input event, not a frame later. */
  onSync(listener: () => void): void {
    this.synced.push(listener)
  }

  /* The rate held at now, below the pick, or null. */
  get holding(): number | null {
    return this.held !== null && this.commanded > 0 && this.held < this.deps.speed.speed ? this.held : null
  }

  /* LB-9 C5: the player flag, handed over once the controller that knows it exists. */
  attachPlayer(player: () => boolean): void {
    this.deps.player = player
  }

  /* True while the resume gate keeps the worker at rest: the commanded rate is unchanged, the wire speed is 0. */
  get resting(): boolean {
    return this.rested
  }

  /* The commanded rate in game-s per wall second: 0 while paused. */
  get rate(): number {
    return this.commanded
  }

  /* Called when the pick changes and by `step` when the hold or the bang changes. Paused sends speed 0 and keeps the last scale, so resuming does not ease back up from the floor. */
  sync(): void {
    const { client, speed } = this.deps
    this.held = this.deps.hold()
    const pick = speed.speed
    if (!(pick > 0)) {
      this.rested = false
      this.commanded = 0
      client.setSpeed(0)
      this.tell()
      return
    }
    this.commanded = this.held === null ? pick : Math.min(pick, this.held)
    const wire = wireOf(this.commanded)
    const scale = this.banged ? wire.scale : 1
    this.rested = this.restFor(this.held)
    client.setSpeed(this.rested ? 0 : wire.speed)
    const player = this.playerNow()
    if (scale !== this.scaleSent || player !== this.playerSent) {
      this.scaleSent = scale
      this.playerSent = player
      client.setPace(scale, player)
    }
    this.tell()
  }

  private tell(): void {
    for (const listener of this.synced) {
      listener()
    }
  }

  private playerNow(): boolean {
    return this.deps.player?.() === true
  }

  private restFor(held: number | null): boolean {
    const { gate, speed } = this.deps
    const pick = speed.speed
    if (gate === undefined || !(pick > 0)) {
      return false
    }
    const rate = held === null ? pick : Math.min(pick, held)
    return gate.closed(held !== null && held < pick, this.banged ? wireOf(rate).scale : 1)
  }

  step(banged: boolean): void {
    const held = this.deps.hold()
    if (banged !== this.banged || held !== this.held || this.playerNow() !== this.playerSent || this.restFor(held) !== this.rested) {
      this.banged = banged
      this.sync()
    }
  }
}
