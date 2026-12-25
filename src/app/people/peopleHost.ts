import type { CivHold } from '../civHold'
import type { PeopleParts } from './peopleWiring'
import type { WatchMode } from '../watchMode'

/* The people's card, watch mode and the hold as the page's other controllers ask for them (LB-147): the civ page is this host, and fills `parts` once the camera and selection exist. */
export class PeopleHost {
  /* The people's card and what drives it, once attachWatch ran. */
  protected parts: PeopleParts | null = null

  /* Watch mode (LB-124), once attachWatch ran. */
  get watching(): WatchMode | null {
    return this.parts?.mode ?? null
  }

  /* The hold for the civilisation looked at (LB-128), once attachWatch ran. */
  get hold(): CivHold | null {
    return this.parts?.hold ?? null
  }

  /* W, the rail's and the tab's Watch buttons. */
  toggleWatch(civ?: number): void {
    this.parts?.toggleWatch(civ)
  }

  get watchActive(): boolean {
    return this.watching?.active === true
  }

  /* A question stands on the people's card (LB-147). */
  get questionUp(): boolean {
    return this.parts?.asking === true
  }

  /* A people that ended stands on the card. */
  get endedStands(): boolean {
    return this.parts?.desk.endedStands === true
  }

  get storyOpen(): boolean {
    return this.parts?.back.isOpen === true
  }

  closeStory(): void {
    this.parts?.back.close()
  }

  closePeople(): void {
    this.parts?.desk.close()
  }

  stopWatch(): void {
    this.parts?.desk.stopWatching()
  }

  deselected(): void {
    this.parts?.desk.deselected()
  }

  /* What a save stores as the clock pick. */
  restingSpeed(current: number): number {
    return this.parts?.restingSpeed(current) ?? current
  }

  /* Early every tick (EventsPhase): a danger of the people on the card, then watch mode's selection check, clock and framing. */
  stepWatch(): void {
    this.parts?.step()
  }
}
