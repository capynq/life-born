# Review of the LB-144 study (rare worlds and objects)

Verdict: the catalogue and most textbook numbers hold. The plan's first item does not work as written, and two of the six morning examples cannot be generated. Fix these before building.

Probes (this folder): giants.ts, first.ts, rogue.ts, plus reruns of count/extra/led/bd. Saves are rules 20; sims ran on the working tree, 3 seeds to 755 s.

## Must fix

1. "10 Jupiters at 30 AU, ring 2 AU" cannot exist in the game. Gas giants form only at x 1 to 3 (2.7 to 8.1 AU), at most 9.4 Jupiters (systems/generate.ts:17-18,23-30,168-176), mostly round small stars (median 0.3 to 0.44 Sun). Stable forward ring (0.45 R_H) in four saves: median 0.15 to 0.16 AU, maximum 0.40 to 0.64 AU. One giant in 21 to 46 passes J1407 b's 0.6 AU (that one is round a 0.04 Sun host). "Three times J1407 b" needs a generator change (wide cold giants). Morning example 2 is wrong as written.
2. Ring age is left out of the expected counts. A dense disc outside Roche gathers into moons; real circumplanetary discs last about 10 to 30 Myr = 4 to 11 game-s. The study's own lightened 100 to 300 game-s is 0.3 to 0.8 Gyr, a strong bend. Gas giants younger than 300 game-s: 26 of 46 (settled-war), 12 of 39, 6 of 21, 6 of 21 (late); under 36 s: 2 to 5. So "1 in 5 gas giants = 9 / 4" becomes about 5 / 1 even at 300 s.
3. "Great rings: no goldens, no RULES_VERSION" is true only under a condition. The sim reads ring presence: features/civs/refresh.ts:47-60 counts ringed giants into civ richness. Giving a ring to a ringless giant through ringSpecFor moves civ digests (resume-exact, galaxy-a-resume). The great disc must be a separate page function that leaves presence alone. It also must not go through ringSpecFor for drawing caches: render/planetSize.ts:49-54 (moon cap) reads ring.outer, its table is keyed on the planets array, and render/surfaceSlot.ts:181 keys the ring on name, x and mass, so an age-fading ring would go stale.
4. "First gas giant gets the great ring" needs saved state (which slot it was; records go when hosts die), so it contradicts "no RULES_VERSION". It is also fragile: first gas giant at t = 155 / 60 / 50 s (seeds 1 to 3); seed 2's was lost by 75 s.
5. Eccentric orbits do not give "long winter, short furnace summer". classify (systems/classify.ts:55-135) takes temperature from x alone; e only picks 1:1 or 3:2 lock. An e 0.9 world would read "temperate" in its zone. Needs climate and habitability work (life and civ digests), or the card must not claim it.
6. "Trojan swarms: none" is wrong if they are a belt kind in SystemSpec.belts: civ richness uses spec.belts.length (refresh.ts:60). Keep them outside spec.belts, or put them in the batch.
7. Golden list is wrong: tests/names-events-golden.test.ts pins no value (it compares a watched run with a quiet one). determinism.test likewise compares runs. Real sim pins: default-universe-golden (body seed 1 and 2, life and planet-life digests, long), cosmos-fate LAMBDA_BOX_SEED1_3000, names-store SIM_FINGERPRINT, life-sim, resume-exact CIV/HAND, galaxy-a-resume (long), possibly life-ladder and save-tolerant (not checked).

## Physics

- Ring/Hill: forward 0.45 R_H circular is right as a ceiling. Published fit (Domingos 2006, from memory): forward 0.49 (1 - 1.03 e) R_H, backward 0.93 (1 - 1.08 e) R_H, R_H taken at semi-major axis. A dense colliding disc is usually cut nearer 0.3 to 0.4 R_H. For 10 MJ, 30 AU, Sun: forward 2.2 / 1.8 / 1.3 / 0.1 AU at e 0 / 0.15 / 0.4 / 0.93; backward 4.1 / 3.4 / 2.3 / about 0. Table arithmetic checks out.
- Backward rings being wider needs a cause: a disc born with a planet turns with it. Backward material means capture or collision, and it is thin. Do not use it for dense great rings.
- Roche "about 2.4 planet radii" is only for equal densities. It is 2.44 (rho_planet / rho_ring)^(1/3): icy debris about 2.2 radii for Saturn, 2.8 Jupiter, about 5 for 10 Jupiters. The game's 2.35 cap is a choice and is conservative for heavy giants.
- What keeps wide rings: youth (dense); a moon that feeds dust (Saturn's E and Phoebe rings, faint, any age); resonances in cold ice (Quaoar's narrow ring far outside Roche). No dense broad great ring at old age.
- Super-puff: fine (Kepler-51 d). Condition is low mass, young, not strongly irradiated; "far from its star" is wrong (real ones are inside 1 AU, and the game's sub-Neptunes exist only at x < 1).
- Stripped core: stripped sub-Neptunes make ordinary 1.5 Earth-radius rocks (common). A TOI-849 b core is 39 Earth masses, above the game's sub-Neptune ceiling of 15; it has to come from a giant slot. Do it as a page look; changing composition changes formsAt and life candidacy.
- Ultra-hot Jupiter: none in the two saves probed (hottest hot Jupiter about 1,370 K, rough estimate; needs over 2,200). Only a rare heavy star with a very close giant could reach it, so do not expect it in play.
- Spin break-up formula right (R is the polar radius); "equator at most 1.5 x pole" is a star rule, not one for rocky bodies (Haumea).
- Deuterium 13 MJ, hydrogen 0.075 Sun: right. Brown dwarf light: game floors at 0.08 Sun, lum 1.4e-4 for all; fair for young heavy ones, too bright for old small ones. Calling it "lightened" is fine.
- Double planet 8:1 (Pluto): right. A "moon heavier than its planet" is a naming/generation fault rather than an unstable orbit; still fix.
- Trojans: ratio over about 25 is right, but it is not "only round giants": any planet round a star passes it. It fails for big giants round brown dwarfs.
- Flybys: real near-misses raise e mostly of the outer world and mostly modestly; e 0.8+ comes mainly from planet scattering or a wide companion (HD 80606 b has one). Backward after "1 in 4 of the stirred" is far too high, and a flat 2D pass gives no cause for it.
- Missed fault: giants are not thinned by host mass (formation.ts:69; only hot Jupiters are), and brown-dwarf "stars" get planets. Late save: 80 planets round single sub-0.075 Sun objects, one a giant; worst planet/host mass ratio 0.10; the generator allows 9.4 MJ round a 21 MJ object. Contradicts the study's own fences and example 5 by luck only.
- Contact pair: the closest generated pair is 0.02 x (about 12 Sun radii); real contact pairs are 2 to 3. Needs separations about 5x below the floor (study's RULES_VERSION note is right).
- Be discs need B stars (about 2.5 Suns up): 9 such stars in settled-war, none in the other saves (late heaviest 1.63). Early game only.
- Not verified (no web access here): J1407 b's orbit and mass fit, Rieder and Kenworthy's mass window, UY Scuti, Achernar.

## Code claims

- e at most 0.4: true (generate.ts:14-16,91). Pairs go to 0.6, moons 0.05.
- Rings at most 2.35 radii: true (rings.ts:47-48).
- Moons heavier: true, 167 of 4,791 late (the summary's "4,796" is city-age). Cause: moon radius 0.1 to 0.6 drawn without regard to the planet.
- Mergers leave no star: true in practice (late ledger: 106 removals, remnantStars 0); in code, mass the dust cap cannot take stays as a remnant (accretion.ts:301-308).
- Sub-hydrogen single stars: 42 late, reproduced; starClass.ts calls them "Red dwarf". 11 of the 42 were drawn as pairs at birth.
- "Almost all rogues are rock or sub-Neptune": false. Gas giants are 12 of 63 (settled-war) and 4 of 36 (late). Rogues are short-lived (4,805 of 4,841 absorbed).
- "4,500 passes to draw from": that is planets stripped, not near-misses; near-misses were not measured.

## Dice where there is a cause

- Great ring: cause is youth plus Hill radius. No dice.
- J1407 b wanderer: cause is a young under-gathered clump (brown dwarf born alone): the study's own "best reading". 1 (settled-war) and 6 (late) are under 300 s old now. No dice.
- Puff: youth and light. Tail: light x age. Core: light x age. Dice only thins these.
- Eccentric and backward: a wide companion (pairs already exist, S-type planets) is the honest cause; flyby for modest e.
- Contact pair: the pairs' accreting stage, not 1 in 30. Double planet: could hang on impacts, born salted is acceptable.
- Chains, Trojans: born salted is fine.

## The promise of a great ring

Better than "first gas giant": every gas giant is born with a great disc (true in nature), sized from its Hill radius, fading over T game-s into moons and today's ring or nothing. The first giant shows one by itself, and so does each later one. No state, no dice, no golden, no RULES_VERSION; deterministic from bornAt and time. In sims, gas giants under 300 s old: 2 to 23 at any sample in the first 13 minutes; under 100 s: 0 to 9. Set T about 100 to 150 (say it is lightened) and keep the drawn disc to the room between orbits; 10 to 40 radii is well inside the Hill limit (median ring ceiling is hundreds of radii).

## Build order

A. Page only (no sim pin, no RULES_VERSION; pixel pins only), each its own commit:
 1. Young great discs on gas giants, plus the disc on a young lone brown dwarf. Separate from ringSpecFor.
 2. Brown dwarf name and banded look (truth fix, light unchanged); card lines and finder "Rare" for two suns, dead sun, runaway, wandering hole.
 3. Tails, ultra-short lava and dust tail, super-puff radius and core look (page rules).
 4. Debris disc and slow dimming, bow shock.
B. One batch, one RULES_VERSION, one re-pin, speed-gate:
 moon mass cap; giants limited by host mass; wide cold giants (only way to "bigger than J1407 b" bound to a star); resonant chains; double planets; eccentric and backward with their climate effect; Trojans if in spec.belts; contact-pair separation; brown dwarf dimming if wanted.
 Order inside: fixes first, eccentric last (largest: record field, climate, drawing near the star).
C. Later: surviving merged stars, massive tail, galaxy forms, hole with a star, pulsar planets.

Morning sheet: example 1 fine as a young brown dwarf (not "a lone giant" unless a young rogue); example 2 needs batch B or restate as "about J1407 b's size, young, round a small star"; example 4 needs batch B climate work; examples 3, 5, 6 fine (5 after the host-mass fix).
