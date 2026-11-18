export interface KindDef {
  id: number
  name: string
  collidable: boolean
  visible: boolean
  massless: boolean
}

export class KindRegistry {
  private readonly byId = new Map<number, KindDef>()
  private readonly byKindName = new Map<string, KindDef>()

  register(def: KindDef): void {
    if (this.byId.has(def.id)) {
      throw new Error(`Kind id ${def.id} is already registered`)
    }
    if (this.byKindName.has(def.name)) {
      throw new Error(`Kind name ${def.name} is already registered`)
    }
    this.byId.set(def.id, def)
    this.byKindName.set(def.name, def)
  }

  get(id: number): KindDef | undefined {
    return this.byId.get(id)
  }

  byName(name: string): KindDef | undefined {
    return this.byKindName.get(name)
  }

  all(): KindDef[] {
    return [...this.byId.values()]
  }
}

export const CORE_KINDS: KindDef[] = [
  { id: 0, name: 'Dust', collidable: true, visible: true, massless: false },
  { id: 1, name: 'Planet', collidable: true, visible: true, massless: false },
  { id: 2, name: 'Star', collidable: true, visible: true, massless: false },
  { id: 3, name: 'BlackHole', collidable: true, visible: true, massless: false },
  { id: 4, name: 'Comet', collidable: true, visible: true, massless: false },
  { id: 5, name: 'DarkMatter', collidable: false, visible: false, massless: false },
  { id: 6, name: 'Probe', collidable: false, visible: true, massless: true },
  { id: 7, name: 'WhiteDwarf', collidable: true, visible: true, massless: false },
  { id: 8, name: 'NeutronStar', collidable: true, visible: true, massless: false },
  { id: 9, name: 'Halo', collidable: false, visible: false, massless: true },
]
