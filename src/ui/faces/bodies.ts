import type { NodKey } from '../nodText'
import type { Charge } from '../shieldCharges.constants'
import { crystal, icicles, peak, snow, tower } from './carved'
import { bird, duck, owl, penguin } from './feathered'
import { angler, fish, narwhal, ray, seahorse, walrus, whale } from './finned'
import { acorn, bear, camel, fox, mammoth, paw, rabbit, ram, stag } from './furred'
import { cube, empire, furry, logic, rebel, tall, warrior, worm } from './heroes'
import { anchor, ship, wave } from './iron'
import type { FaceKit } from './kit'
import { ape, chair, dolphin, egg, hunter, machine, monk, tripod } from './legends'
import { cactus, flower, leaf, mushroom, palm, tree, tulip, wheat } from './rooted'
import { frog, lizard, serpent, turtle } from './scaled'
import { bee, beetle, butterfly, crab, scorpion, shrimp } from './shelled'
import { comet, eye, flame, moon, ringed, spiral, star, sun } from './sky'
import { jelly, nautilus, octopus, shell, snail, worms } from './soft'

/* Whose face a people wears: that of the sign on its shield, so shield and face agree (LB-134). */
export const BODIES: Readonly<Record<Charge | NodKey, (k: FaceKit) => void>> = {
  ...{ stag, paw, acorn, rabbit, ram, fox, bear, mammoth, camel },
  ...{ bird, owl, duck, penguin },
  ...{ frog, turtle, serpent, lizard },
  ...{ fish, whale, ray, seahorse, angler, walrus, narwhal },
  ...{ crab, shrimp, beetle, scorpion, bee, butterfly },
  ...{ octopus, shell, snail, nautilus, jelly, worms },
  ...{ tree, leaf, flower, wheat, tulip, palm, mushroom, cactus },
  ...{ crystal, snow, icicles, peak, tower },
  ...{ sun, moon, star, spiral, ringed, flame, comet, eye },
  ...{ wave, anchor, ship },
  ...{ logic, warrior, cube, worm, tall, furry, empire, rebel },
  ...{ monk, hunter, egg, machine, chair, tripod, dolphin, ape },
}
