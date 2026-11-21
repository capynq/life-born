export type TypedName = 'Float64Array' | 'Float32Array' | 'Int32Array' | 'Uint32Array' | 'Int16Array' | 'Uint16Array' | 'Int8Array' | 'Uint8Array'

export interface SectionEntry {
  type: TypedName
  offset: number
  length: number
}

const CTORS: Record<TypedName, { new (buffer: ArrayBuffer): ArrayBufferView & ArrayLike<number>; BYTES_PER_ELEMENT: number }> = {
  Float64Array,
  Float32Array,
  Int32Array,
  Uint32Array,
  Int16Array,
  Uint16Array,
  Int8Array,
  Uint8Array,
}

const NAMED_TYPES = new Map<string, TypedName>(Object.keys(CTORS).map((name) => [name, name as TypedName]))

export class CodecError extends Error {}

export interface EncodeContext {
  table: SectionEntry[]
  chunks: Uint8Array[]
  size: number
}

export function newEncodeContext(): EncodeContext {
  return { table: [], chunks: [], size: 0 }
}

function specialNumber(value: number): string | null {
  if (Number.isNaN(value)) {
    return 'NaN'
  }
  if (value === Infinity) {
    return 'Infinity'
  }
  if (value === -Infinity) {
    return '-Infinity'
  }
  if (Object.is(value, -0)) {
    return '-0'
  }
  return null
}

function isPlainObject(value: object): value is Record<string, unknown> {
  const proto = Object.getPrototypeOf(value) as unknown
  return proto === Object.prototype || proto === null
}

function typedNameOf(value: object): TypedName | null {
  if (!ArrayBuffer.isView(value)) {
    return null
  }
  const name = value.constructor.name
  return NAMED_TYPES.has(name) ? (name as TypedName) : null
}

export function encodeTree(value: unknown, ctx: EncodeContext): unknown {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return value
  }
  if (value === undefined) {
    return { $n: 'undefined' }
  }
  if (typeof value === 'number') {
    const special = specialNumber(value)
    return special === null ? value : { $n: special }
  }
  if (typeof value !== 'object') {
    throw new CodecError(`cannot save a ${typeof value} value`)
  }
  const typed = typedNameOf(value)
  if (typed !== null) {
    const view = value as unknown as ArrayBufferView
    const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice()
    ctx.table.push({ type: typed, offset: ctx.size, length: bytes.byteLength })
    ctx.chunks.push(bytes)
    ctx.size += bytes.byteLength
    return { $t: ctx.table.length - 1 }
  }
  if (Array.isArray(value)) {
    return value.map((item) => encodeTree(item, ctx))
  }
  if (value instanceof Map) {
    return { $m: [...value.entries()].map(([k, v]) => [encodeTree(k, ctx), encodeTree(v, ctx)]) }
  }
  if (value instanceof Set) {
    return { $s: [...value.values()].map((item) => encodeTree(item, ctx)) }
  }
  if (!isPlainObject(value)) {
    throw new CodecError('cannot save a value of this kind')
  }
  const keys = Object.keys(value)
  if (keys.some((key) => key.startsWith('$'))) {
    return { $o: keys.map((key) => [key, encodeTree(value[key], ctx)]) }
  }
  const out: Record<string, unknown> = {}
  for (const key of keys) {
    out[key] = encodeTree(value[key], ctx)
  }
  return out
}

export function decodeTree(node: unknown, table: readonly SectionEntry[], bytes: Uint8Array): unknown {
  if (node === null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
    return node
  }
  if (Array.isArray(node)) {
    return node.map((item) => decodeTree(item, table, bytes))
  }
  if (typeof node !== 'object') {
    throw new CodecError('malformed value')
  }
  const keys = Object.keys(node)
  if (keys.length === 1 && keys[0].startsWith('$')) {
    return decodeMarker(keys[0], (node as Record<string, unknown>)[keys[0]], table, bytes)
  }
  const out: Record<string, unknown> = {}
  for (const key of keys) {
    out[key] = decodeTree((node as Record<string, unknown>)[key], table, bytes)
  }
  return out
}

function decodeMarker(marker: string, payload: unknown, table: readonly SectionEntry[], bytes: Uint8Array): unknown {
  if (marker === '$n') {
    const names: Record<string, number> = { NaN: NaN, Infinity, '-Infinity': -Infinity, '-0': -0 }
    if (payload === 'undefined') {
      return undefined
    }
    if (typeof payload === 'string' && payload in names) {
      return names[payload]
    }
    throw new CodecError('malformed number')
  }
  if (marker === '$t') {
    const entry = typeof payload === 'number' ? table[payload] : undefined
    if (entry === undefined) {
      throw new CodecError('missing column section')
    }
    const Ctor = CTORS[entry.type]
    const slice = bytes.slice(entry.offset, entry.offset + entry.length)
    return new Ctor(slice.buffer)
  }
  if (marker === '$m' && Array.isArray(payload)) {
    return new Map(payload.map((pair: unknown) => {
      if (!Array.isArray(pair) || pair.length !== 2) {
        throw new CodecError('malformed map')
      }
      return [decodeTree(pair[0], table, bytes), decodeTree(pair[1], table, bytes)] as const
    }))
  }
  if (marker === '$s' && Array.isArray(payload)) {
    return new Set(payload.map((item) => decodeTree(item, table, bytes)))
  }
  if (marker === '$o' && Array.isArray(payload)) {
    const out: Record<string, unknown> = {}
    for (const pair of payload as unknown[]) {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string') {
        throw new CodecError('malformed object')
      }
      out[pair[0]] = decodeTree(pair[1], table, bytes)
    }
    return out
  }
  throw new CodecError(`unknown value marker ${marker}`)
}

export function sectionsOk(table: unknown, total: number): table is SectionEntry[] {
  if (!Array.isArray(table)) {
    return false
  }
  return table.every((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) {
      return false
    }
    const { type, offset, length } = entry as SectionEntry
    if (!NAMED_TYPES.has(type) || !Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 0 || offset + length > total) {
      return false
    }
    return length % CTORS[type].BYTES_PER_ELEMENT === 0
  })
}

export async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export async function gunzipBytes(bytes: Uint8Array, cap: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    total += value.byteLength
    if (total > cap) {
      await reader.cancel()
      throw new CodecError('the file is too large once unpacked')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.byteLength
  }
  return out
}
