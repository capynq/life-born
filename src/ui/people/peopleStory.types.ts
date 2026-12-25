/* One age of a people in the look-back; `look`: a picture of their world then can be opened. */
export interface StoryAge {
  key: string
  icon: string
  tip: string
  state: 'on' | 'now' | 'off'
  look: boolean
}

export interface StoryMoment {
  key: string
  icon: string
  /* A living war's two colours, in place of a picture. */
  pair?: [string, string]
  tip: string
  when: string
  /* How many moments of the same look and time this one stands for; absent for one. */
  count?: number
  /* A click leads somewhere. */
  leads: boolean
}

/* An earlier people of their world. */
export interface StoryEarlier {
  key: string
  emblem: string
  tip: string
  leads: boolean
}

export interface PeopleStoryView {
  name: string
  earlier: readonly StoryEarlier[]
  ages: readonly StoryAge[]
  moments: readonly StoryMoment[]
}
