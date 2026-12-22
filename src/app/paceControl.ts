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
  /* A resume keeps the worker at rest until it has the pace about to be commanded (ResumeGate). */
  gate?: { closed(scale: number | null): boolean }
}

/* The one sender of `setSpeed` and `setPace`. The player's pick is a rate (`SpeedControl.speed`); this turns it, or an ask's hold if lower, into the worker's speed and scale. Nothing slow goes out before the bang: a step is 25.7 h of wall time at 1 yr/s and the bang is a step-keyed command. */
export class PaceControl {
  /* Null until the first `step` has said whether the bang happened. */
  private banged: boolean | null = null
  private held: number | null = null
  private scaleSent = 1
  private playerSent = false
  private commanded = 0
  private rested = false
  private dropping = false
  private readonly synced: (() => void)[] = []
  private about: () => { civ: number } | null = () => null

  constructor(private readonly deps: PaceDeps) {}

  /* LB-128: the hold for the civilisation looked at, handed over once the civ page exists. */
  attachHold(hold: () => number | null, about: () => { civ: number } | null): void {
    this.deps.hold = hold
    this.about = about
  }

  /* A war began on the world the clock is held for: the slower scale that goes out next has no ease, or years of the war would pass inside it. Every other change eases. */
  dropAtOnce(): void {
    this.dropping = true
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

  /* Called when the pick changes and by `step` when the hold or the bang changes. Paused sends speed 0 and keeps the last scale, so resuming does not ease back up from the floor. The scale goes out before the speed: a worker at rest takes it at once, so unpausing on a changed pick starts at that pick. */
  sync(): void {
    const { client, speed } = this.deps
    this.held = this.deps.hold()
    const dropping = this.dropping
    this.dropping = false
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
    const player = this.playerNow()
    if (scale !== this.scaleSent || player !== this.playerSent) {
      const atOnce = dropping && scale < this.scaleSent
      this.scaleSent = scale
      this.playerSent = player
      client.setPace(scale, player, atOnce)
    }
    client.setSpeed(this.rested ? 0 : wire.speed)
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
    return gate.closed(this.banged === null ? null : this.banged ? wireOf(rate).scale : 1)
  }

  step(banged: boolean): void {
    const held = this.deps.hold()
    if (banged !== this.banged || held !== this.held || this.playerNow() !== this.playerSent || this.restFor(held) !== this.rested) {
      this.banged = banged
      this.sync()
    }
  }
}
