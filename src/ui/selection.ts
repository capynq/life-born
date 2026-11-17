export const ABSORB_HOLD_MS = 2000

export type SelectionStatus = 'none' | 'tracking' | 'absorbed' | 'closed'

export function retarget(selection: Selection, id: number, keepFollow: boolean, onBody = false): void {
  selection.select(id)
  if (!keepFollow) {
    return
  }
  if (selection.following) {
    selection.setFollowBody(selection.followsBody && onBody)
  } else {
    selection.toggleFollow(onBody)
  }
}

export function lockFollowBody(selection: Selection): void {
  if (selection.following) {
    selection.setFollowBody(true)
  } else {
    selection.toggleFollow(true)
  }
}

export function indexOfId(ids: ArrayLike<number>, count: number, id: number): number {
  for (let i = 0; i < count; i++) {
    if (ids[i] === id) {
      return i
    }
  }
  return -1
}

export class Selection {
  private selectedId: number | null = null
  private followed = false
  private onBody = false
  private missingSince: number | null = null

  get id(): number | null {
    return this.selectedId
  }

  get following(): boolean {
    return this.followed
  }

  get followsBody(): boolean {
    return this.followed && this.onBody
  }

  select(id: number): void {
    if (id !== this.selectedId) {
      this.followed = false
      this.onBody = false
    }
    this.selectedId = id
    this.missingSince = null
  }

  clear(): void {
    this.selectedId = null
    this.followed = false
    this.onBody = false
    this.missingSince = null
  }

  toggleFollow(onBody = false): boolean {
    if (this.selectedId === null) {
      return false
    }
    this.followed = !this.followed
    this.onBody = this.followed && onBody
    return this.followed
  }

  setFollowBody(onBody: boolean): void {
    this.onBody = this.followed && onBody
  }

  stopFollowing(): void {
    this.followed = false
    this.onBody = false
  }

  observe(present: boolean, now: number): SelectionStatus {
    if (this.selectedId === null) {
      return 'none'
    }
    if (present) {
      this.missingSince = null
      return 'tracking'
    }
    if (this.missingSince === null) {
      this.missingSince = now
    }
    if (now - this.missingSince >= ABSORB_HOLD_MS) {
      this.clear()
      return 'closed'
    }
    return 'absorbed'
  }
}
