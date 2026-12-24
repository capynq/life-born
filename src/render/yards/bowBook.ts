interface Kept {
  sysId: number
  slot: number
  civ: number
  far: number
  side: number
  draw: number
}

export interface Launching {
  slot: number
  civ: number
  /* The system it is bound for. */
  far: number
}

/* The side each colony ship bows to as it turns off its slip (LB-143, step 9). The nearer side changes where the leg lies right against the slip, and both turn as their world goes round, so a ship keeps the side it left by until it is gone from the draws. Launches are told apart by where they are bound. */
export class BowBook {
  private kept: Kept[] = []
  private draws = 0

  begin(): void {
    this.kept = this.kept.filter((k) => k.draw === this.draws)
    this.draws++
  }

  forget(): void {
    this.kept.length = 0
  }

  /* The side a launch keeps; `now` is the one it takes when it is new. */
  sideOf(sysId: number, ship: Launching, now: number): number {
    const { slot, civ, far } = ship
    let own = this.kept.find((k) => k.sysId === sysId && k.slot === slot && k.civ === civ && k.far === far)
    if (own === undefined) {
      own = { sysId, slot, civ, far, side: now, draw: this.draws }
      this.kept.push(own)
    }
    own.draw = this.draws
    return own.side
  }
}
