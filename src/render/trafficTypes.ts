/* In-system traffic as the system view draws it (LB-133 step 6, docs/design/2026-12-11-traffic-and-zoom-levels.md sections 2 and 3). The steady flow is built page-side from the civ tables (src/app/systemTraffic.ts), every number a rule on a real field; at a slow clock the watched system's lanes are drawn from the worker's trip rows instead, one craft a row (TripCraft, src/app/tripBook.ts). */

/* One star's traffic: the people seated on one of its worlds and the swarm round it. */
export interface SystemCraft {
  sysId: number
  /* The seated people, -1 for none here (a swarm on a colony light). */
  civ: number
  hue: number
  /* The seat world's slot round this star, -1 for none. */
  seat: number
  /* The seat world's record has ended (its card says the people live on elsewhere): no hops and no shuttles from it, whatever the civ rows say. */
  left: boolean
  /* How far the hops reach: 0 none, 1 the seat's moons and its nearest worlds, 2 every world. */
  hops: number
  /* Craft on each hop lane at once, on average (the lanes share the rounded total, nearest first). */
  busy: number
  /* Habitats on the seat's ring that shuttles serve, 0 for none, and the ring itself (0 to 1), which places them as the ring mark does. */
  habitats: number
  ring: number
  /* Builders on their way to the swarm at once, 0 when it is not growing. */
  builders: number
  builderHue: number
  /* The slot the builders leave from (the builder's seat here), -1 for the system's inner rocky worlds. */
  builderSeat: number
  /* The share of the star's light the swarm catches, 0 for none. */
  swarm: number
}

/* A real launch (a civShips row) leaving or reaching this star, drawn on the system's own leg of its path. */
export interface CraftLeg {
  /* The host star's body id. */
  host: number
  hue: number
  /* The world it leaves or reaches, -1 for the star. */
  slot: number
  /* Unit heading toward the other system, in screen axes. */
  dx: number
  dy: number
  /* 0 at the world, 1 at the edge of the system. */
  u: number
  inbound: boolean
  probe: boolean
}

/* One real trip of the watched system (a sysTrips row, LB-133 sysTrips) as the system view draws it: its ends as the row gives them (a planet slot with a moon, or a TRIP_PLACE with a habitat), when it left, and where it is now: `u` 0 at its start and 1 at its end, `back` when it is flying home (a recall), `flash` the age of a loss's flash from 0 to 1 (-1 for none). */
export interface TripCraft {
  id: number
  civ: number
  kind: number
  fromSlot: number
  fromMoon: number
  toSlot: number
  toSub: number
  depart: number
  arrive: number
  cargo: number
  outcome: number
  u: number
  back: boolean
  flash: number
}
