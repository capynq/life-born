import { type EffectContext, FAST_EFFECT_SPEED, MEMORY_S, effectsFor } from '../../render/effects'
import { C } from '../../render/palette'
import { Kind } from '../../sim/bodies'
import { indexOfId } from '../../ui/selection'
import { remnantBook } from '../../render/remnantBook'
import { BIG_BANG } from '../../ui/titleCard'
import type { Input } from '../input'
import type { BangFx } from '../../render/bangFx'
import type { SceneRenderer } from '../../render/scene'
import type { Hud } from '../../ui/hud'
import type { Milestones } from '../../ui/milestones'
import type { Onboarding } from '../../ui/onboarding'
import type { RogueCauses } from '../../ui/rogueCauses'
import type { TitleCard } from '../../ui/titleCard'
import type { SavePersistence } from '../../save/persist'
import type { SimClient } from '../../worker/client'
import type { PlanetResume } from '../planetResume'
import type { FrameIntake } from '../frameIntake'
import type { FeedWiring } from '../feedWiring'
import type { GalaxyWatch } from '../galaxies'
import type { LifeWatch } from '../lifeWatch'
import type { CivLayer } from '../civLayer'
import type { CivPage } from '../civWiring'
import type { HandWiring } from '../handWiring'
import type { Opening } from '../opening'
import type { SelectionControl } from '../selectionControl'
import type { SimEvent } from '../../engine/events'
import type { TickContext } from '../tickContext'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import { StarHeirs } from '../starHeirs'
import { noteTorn } from '../tornWorld'
import type { WorldLookup } from '../worldLookup'

const STAR_FLASH_RADIUS = 12
const STAR_FLASH_DURATION = 0.9
const COLLISION_FLASH_RADIUS = 16
const COLLISION_FLASH_DURATION = 1
const COLLISION_SHOCK_RADIUS = 60
const COLLISION_SHOCK_DURATION = 1.6
const COLLISION_NEBULA_RADIUS = 80
const COLLISION_NEBULA_DURATION = MEMORY_S

export interface EventsPhaseDeps {
  client: SimClient
  intake: FrameIntake
  persist: SavePersistence
  scene: SceneRenderer
  hud: Hud
  feedWiring: FeedWiring
  opening: Opening
  bangFx: BangFx
  galaxyWatch: GalaxyWatch
  lifeWatch: Pick<LifeWatch, 'noteEvent'>
  civs: Pick<CivLayer, 'noteEvent'>
  civPage: Pick<CivPage, 'noteEvent' | 'stepWatch'>
  hand: Pick<HandWiring, 'noteEvent'>
  milestones: Milestones
  onboarding: Onboarding
  titleCard: TitleCard
  rogueCauses: RogueCauses
  selector: SelectionControl
  cam: CameraControl
  closeUp: CloseUp
  planetResume: Pick<PlanetResume, 'restore'>
  lookup: Pick<WorldLookup, 'hostAt'>
  input: Pick<Input, 'noteBang'>
}

export class EventsPhase {
  private readonly heirs: StarHeirs
  private readonly d: EventsPhaseDeps

  constructor(deps: EventsPhaseDeps) {
    this.d = deps
    this.heirs = new StarHeirs(deps)
  }

  pollBang(c: TickContext): void {
    const { client, bangFx } = this.d
    const { at } = c
    if (bangFx.poll(at)) {
      client.command({ type: 'bang' })
    }
  }

  applyPendingSelect(): void {
    const { client, persist, selector, planetResume } = this.d
    const liveFrame = client.latest
    persist.observeLive(liveFrame)
    const pendingPick = persist.takePendingSelect(liveFrame)
    if (pendingPick !== null && liveFrame !== null && indexOfId(liveFrame.id, liveFrame.count, pendingPick.id) >= 0) {
      selector.selectStar(pendingPick.id)
      if (pendingPick.following) {
        selector.followStar()
      }
      planetResume.restore(pendingPick.id, liveFrame)
    }
  }

  drainFeed(c: TickContext): void {
    const { client, feedWiring } = this.d
    const feedBatch = client.drainFeed()
    feedWiring.intake(feedBatch)
    c.feedBatch = feedBatch
  }

  playEvents(c: TickContext): void {
    this.playSimEvents(c)
    this.d.civPage.stepWatch()
  }

  /* A star that ends in another body, a world torn away from its star. */
  private noteEnds(raw: SimEvent): void {
    this.heirs.note(raw)
    noteTorn(this.d, raw)
  }

  private playSimEvents(c: TickContext): void {
    const { client, intake, scene, hud, feedWiring, opening, bangFx, galaxyWatch, milestones, onboarding, titleCard, input } = this.d
    const { at, realTime } = c
    const fastEffects = (client.latest?.effectiveSpeed ?? 0) > FAST_EFFECT_SPEED
    remnantBook.clock(client.latest?.time ?? 0)
    for (const raw of client.drainEvents()) {
      const event = intake.pairs.note(raw)
      this.noteEnds(raw)
      remnantBook.note(event, realTime)
      if (event.type === 'cosmicFate') {
        opening.onEvent(event.kind)
        continue
      }
      const holeMass = event.type === 'blackHoleCapture' ? intake.massOf(event.holeId) : undefined
      const effectContext: EffectContext = { fast: fastEffects, holeMass, clouds: scene.cloudLevel !== 'off' }
      galaxyWatch.noteEvent(event)
      this.d.lifeWatch.noteEvent(event, at)
      this.d.civs.noteEvent(event, realTime)
      this.d.civPage.noteEvent(event, realTime)
      this.d.hand.noteEvent(event)
      feedWiring.noteEvent(event, at, holeMass)
      if (event.type === 'bang') {
        input.noteBang(at)
        onboarding.notify('bang', at)
        milestones.notify('bang', at)
        bangFx.bang(at)
        titleCard.request(BIG_BANG, at, true)
      } else if (event.type === 'starBorn') {
        onboarding.notify('firstStar', at)
        if (!milestones.has('star')) {
          opening.noteFirstStar(event.id, event.x, event.y, event.time, realTime)
        }
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: STAR_FLASH_DURATION,
          radius: STAR_FLASH_RADIUS,
          color: C.starPale,
        })
        for (const effect of effectsFor(event, realTime, effectContext)) {
          scene.effects.add(effect)
        }
      } else if (event.type === 'starCollision') {
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_FLASH_DURATION,
          radius: COLLISION_FLASH_RADIUS,
          color: C.white,
        })
        scene.effects.add({
          kind: 'shockwave',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_SHOCK_DURATION,
          maxRadius: COLLISION_SHOCK_RADIUS,
          color: C.peach,
        })
        scene.effects.add({
          kind: 'nebula',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_NEBULA_DURATION,
          radius: COLLISION_NEBULA_RADIUS,
          ramp: event.remnantKind === Kind.BlackHole ? 'warm' : 'magenta',
          seed: Math.round(event.time * 1000) >>> 0,
        })
      } else if (event.type === 'capGrew') {
        hud.flashDust()
      } else {
        for (const effect of effectsFor(event, realTime, effectContext)) {
          scene.effects.add(effect)
        }
      }
    }
  }

  noteFeedRecords(c: TickContext): void {
    const { galaxyWatch, rogueCauses } = this.d
    const { feedBatch } = c
    for (const record of feedBatch) {
      if (record.type === 'planetStripped') {
        rogueCauses.record(record.subjectId, record.value, { cause: String(record.extra?.cause ?? 'ejected'), rogue: record.otherId >= 0, origin: record.names?.subject })
      }
      if (record.type === 'quasarWind') {
        galaxyWatch.noteWind(record.subjectId, record.time)
      }
    }
  }
}
