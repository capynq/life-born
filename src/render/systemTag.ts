/* A planet's name waiting for a place beside its world: the world's centre and its drawn reach, rings and close moons included, in art px. With a `side` it is a box, that far to the right and left and `r` up and down. */
export interface SystemTag {
  text: string
  x: number
  y: number
  r: number
  side?: number
  size: number
}

/* Something drawn that no tag may cover, in art px: a disc, or with a `side` a box that far to the right and left and `r` up and down. */
export interface TagDisc {
  x: number
  y: number
  r: number
  side?: number
  /* Where something only passes now and then: a tag goes elsewhere if it can, and else lies over it. */
  soft?: boolean
}

/* What the last draw of the system view leaves for the tags: the named worlds and every disc. */
export interface SceneTags {
  names: SystemTag[]
  discs: TagDisc[]
}
