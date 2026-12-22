/* The words for a record whose people lost its world and came back to it (LB-133): its end is the loss of the place, and a later record of theirs stands on the world. */
export const RETURNED_COPY = {
  end: 'They lost this world',
  lived: 'lost this world and came back',
  next: (name: string): string => `Then the ${name} came back`,
  whoTip: (name: string): string => `The ${name} lost this world and came back to it`,
} as const
