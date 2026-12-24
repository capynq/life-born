## LB-144 step B: plan with measurements (nothing built; waiting for your go)

**Method.** Seeds 1 to 3, headless under bun, to 100 game-minutes. The rules were then applied offline to every star born; nothing changes in the sim yet. Counts read seed 1 · 2 · 3 and are cumulative.

The scratch copy is `/private/tmp/claude-501/s/162941065142/scratchpad/lb144/simB/` (HEAD 278075a plus step A as it then stood), with scripts in `probe/`. Its `src/features/planetSystems/strip.ts` carries probe logging, so revert that before building from the copy. The live tree was not edited. Nothing is committed and no browser was used.

### Three findings that change the card

1. **Great rings turn up, but passing stars take the planet.** Today's widest birth disc is 0.45 to 1.24 AU across. Wide giants give discs of 3 AU or more, but almost none stay bound (0 to 3 per universe at 40 min).
2. **The accreting stage cannot make two stars in one skin.** It holds a white dwarf and a donor. The honest cause is the closest unevolved pairs losing spin and closing up.
3. **Very eccentric orbits cross their neighbours.** With today's spacing only e ≤ about 0.5 clears them, so e 0.6 to 0.8 needs the inner planets gone.

### Rules, in build order

Sources are from memory and unverified.

| # | Item | Cause and rule | Source or lightening | Size, risk |
|---|---|---|---|---|
| 1 | Moon mass | Clamp a moon's radius so its mass is ≤ 0.1 of its planet's, after the draw, so no roll moves | Charon/Pluto 0.12 is the largest known | S, low. About 20% of moons shrink |
| 2 | Giant limit | Never formed if mass > 1% of the host's. No giants or sub-Neptunes round brown dwarfs | Core accretion ceiling; Johnson 2010 | S, low. About 10% of late giants go |
| 3 | Wide cold giant | Disc instability. Extra salted slot at x 10–35 (27–95 AU), 3–10 Jupiters. Chance 6% for hosts ≥ 1.5 Sun, 0.8% for 0.8–1.5, none below. Must pass the pair's stable range. No slot if the chain already has 8. No passing-star stripping while its disc stands (120 s) | GPIES 2019 (about 9% of heavy stars). The stripping grace is lightened | M. Wider camera fit for those systems |
| 4 | Resonant chain | Systems with ≥ 3 small planets, 0.6%: snap the spacing to 2:1 or 3:2 | TRAPPIST-1, Kepler-223 | S. Some worlds change climate class |
| 5 | Contact pair | Close pairs under 0.0225x, 30%: after 1–2 Gyr (360–720 s) separation drops to 0.0045x (about 2.6 Sun radii) | W UMa stars, about 1 in 500 | S–M. Pair drawing at a very small size |
| 6 | Double planet | 0.2% of hosts with a rocky or icy world: a partner of 0.5–1 its mass, no other moons. The sim treats the pair as one world | Lightened (giant impact); no sim cause, so a salted roll | M–L, mostly page |
| 7 | Eccentric and backward | Only with a mid or wide companion: 1.2% of such hosts get e 0.5–0.8 on the outermost planet, a quarter of them backward. Crossing inner planets never formed. Climate takes mean flux 1/√(1−e²) | Companion at a tilt we do not draw (lightened in a flat box); Williams & Pollard 2002 | L. Largest; climate and life move |
| 8 | Ring galaxy | A small galaxy (mass ratio 0.1–0.5) falls in nearly head-on (offset < 0.35 of the halo radius) on one with ≥ 12 stars | Real ones are far rarer (lightened) | M |

**Ring galaxies.** The sim knows the merger and both masses, but the fall's direction and offset are lost at the merge step. It also absorbs the small halo on contact, so nothing passes through, and real stars will not form a ring. With two saved numbers it can be a page drawing by cause.

### Expected counts per universe

| | 13 min | 40 min | 100 min |
|---|---|---|---|
| Stars born | 659·682·689 | 1731·1842·2017 | 3319·3530·3700 |
| Moons heavier than planet today | 56·39·52 | 161·137·178 | 316·306·360 |
| Moons over 0.1 (clamped) | 359·353·320 | 1147·1217·1292 | 2338·2543·2643 |
| Giants over 1% of host | 4·0·1 | 16·24·32 | 64·84·112 |
| Gas-envelope planets on brown dwarfs | 1·0·0 | 7·11·8 | 27·37·48 |
| Wide giants | 2·7·7 | 11·13·15 | 15·15·17 |
| **Great ring (≥ 3 AU), with grace** | 2·7·5 | 7·10·10 | 10·12·12 |
| Same without grace, lasting ≥ 30 s | 1·2·1 | 3·4·4 | not measured past 38 min |
| Resonant chains | 2·1·2 | 4·8·7 | 9·18·11 |
| Contact pairs (counted at birth) | 2·1·0 | 2·3·0 | 5·6·0 |
| Double planets | 1·0·1 | 2·0·2 | 4·6·3 |
| Wild orbits | 2·2·1 | 4·5·5 | 8·8·8 |
| **of which backward (great)** | 1·0·0 | 2·0·2 | 4·0·3 |
| Ring galaxies | 0·1·0 | 1·3·0 | 2·6·2 |
| Hosts with something rare or great | 9·11·11 | 23·29·28 | 41·53·38 |

That is about 1 star in 65 with something rare, and about 1 in 350 with something great (1 in 500 or rarer by 100 min). The first great ring is born at 3.4, 2.7 and 2.0 min. It exists early, but whether the player sees it is decision 2.

### State, goldens, page readers, cost

Golden groups:
- **B (body hashes):** `056cb8eeaef466da`, `426d430c2685b908`, `cc4b03a51a75a4a9`, `8bceec0e178c1752`, `c80c858cdc4c4a30`.
- **L (life):** `cf8b75a33ed65e0f`, `818b817a208a4236`, `9a90e31839510fd4`, `86e1b2a4eb533d98`, `c36c873d89a32ce1`, `3a6704f240f5b7ce`, possibly `8d9366881a082214`.
- **C (civ and hand):** `71d15b844d6b0ea8`, `625b23a42851cb60`, `bcbc401d28a6e031`, `fe3c874de21a19c1`.

These are predictions from reading the code, not from a run. Body hashes move because changed planets change which rogues passing stars tear loose.

| # | Saved or record field | Goldens | Page code that reads the change |
|---|---|---|---|
| 1 | none | L (moon life) | none to edit (moon drawing and facts read the radius) |
| 2 | none (existing `barren` bits) | B, L, C | none (hidden slots already honoured) |
| 3 | none (spec slot, `barren`, `mask`) | B, L, C | camera reach, pair keep-out, orbit and size tables, traffic outer lane, disc room. Civ richness gains its ring and moons; comets never target giants. Kuiper belt must be computed before the slot is added |
| 4 | none | B, L, C | none beyond a card line |
| 5 | none (`a` already saved) | pair tests only | pair paths and card words |
| 6 | none (spec field) | L if dropped moons had life | map, close view, portrait, card |
| 7 | new `wild` field on `SystemRecord` | B, L, C | effective spec (so comets, life, civs follow), orbit direction, orbit drawing, card. Habitability follows the mean flux |
| 8 | two numbers on each merger, two galaxy frame columns | none | galaxy drawing |

All of it rides one `RULES_VERSION` bump (22 to 23), with `DEFAULT_GOLDEN` re-pinned once. Sim cost should be negligible, since everything is decided at birth or in the spec and rogues are already capped at 160. The speed gate still runs.

### Leave out

- Passing stars as a cause of eccentricity: about 90% of stars have had a close pass, so it is not a rare cause.
- Scattering as a second source of wide giants.
- Mergers of contact pairs.
- Real stellar rings in galaxies.
- Brown-dwarf dimming.

### The three decisions that matter most

1. **Rates.** The table is the set nearest your target (1 in 65). Some seeds have none of a given kind at 13 min. A richer set (about 1 in 30) puts every kind but backward and ring galaxy into all three seeds. **Recommend the table's set**; each rate is one constant.
2. **Making the first great ring meet the player.** It lasts 2 minutes on one star among hundreds. **Recommend the stripping grace, plus one feed line naming the star** when a great ring or backward world appears. The feed line is a gameplay call, so it may need the owner.
3. **Wild orbits.** **Recommend removing the crossing inner planets and using mean-flux climate only**, with frost far and thaw near drawn but not simulated. The cheaper choice, e ≤ 0.5 with nothing removed, barely reads as wild.

Not verified: how many habitable moons the clamp takes away, how climate classes shift with chains and wild orbits, and every golden prediction.
