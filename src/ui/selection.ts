export type SelectionStatus = 'none' | 'tracking' | 'absorbed'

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

/* What every module but SelectionControl may see of the star selection: it reads, and SelectionControl alone selects and follows. */
export type SelectionView = Pick<Selection, 'id' | 'following' | 'followsBody' | 'observe'>

export class Selection {
  private selectedId: number | null = null
  private followed = false
  private onBody = false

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
  }

  clear(): void {
    this.selectedId = null
    this.followed = false
    this.onBody = false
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

  /* A selection whose body has left the frame stays 'absorbed' until the player closes or replaces it. */
  observe(present: boolean): SelectionStatus {
    if (this.selectedId === null) {
      return 'none'
    }
    return present ? 'tracking' : 'absorbed'
  }
}
