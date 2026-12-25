/* What the pilot has grown into: found on the way, and kept from star to star. */
export interface Grown {
  /* The hoops on his boots, with which he leaps. */
  springs: boolean
}

export const newGrown = (): Grown => ({ springs: false })
