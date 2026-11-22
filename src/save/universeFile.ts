import { LIMITS } from '../config'
import { isReadableRecord } from './persist'
import { optionsAtRules, SAVE_FORMAT, UNIVERSE_OPTION_KEYS, universeKey, type SaveRecord, type UniverseOptions } from './format'
import { CodecError, decodeTree, encodeTree, gunzipBytes, gzipBytes, newEncodeContext, sectionsOk, type SectionEntry } from './universeCodec'

export const UNIVERSE_FILE_FORMAT = 'life-born-universe'
export const UNIVERSE_FILE_VERSION = 1
export const MAX_UNIVERSE_FILE_BYTES = 32 * 1024 * 1024
const MAX_UNPACKED_BYTES = 3 * MAX_UNIVERSE_FILE_BYTES
const MAGIC = new TextEncoder().encode('LBU1')
const MAX_SEED = 4294967295
const FATES = ['lambda', 'freeze', 'crunch', 'rip']

export class UniverseFileError extends Error {}

function fail(message: string): never {
  throw new UniverseFileError(message)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function checkOptions(value: unknown): UniverseOptions {
  if (!isObject(value)) {
    fail('the universe options are missing')
  }
  const numbers: string[] = ['scale', 'voidContrast']
  const bools: string[] = ['binaries', 'halos', 'smbh', 'keepBirthMass', 'envelopeEscapes', 'cosmos']
  for (const key of numbers) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      fail(`universe option ${key} is not a number`)
    }
  }
  for (const key of bools) {
    if (typeof value[key] !== 'boolean') {
      fail(`universe option ${key} is not on or off`)
    }
  }
  if (value.bhRule !== 'vent' && value.bhRule !== 'decline') {
    fail('universe option bhRule is not recognised')
  }
  if (value.spin !== null && (typeof value.spin !== 'number' || !Number.isFinite(value.spin))) {
    fail('universe option spin is not recognised')
  }
  if (typeof value.fate !== 'string' || !FATES.includes(value.fate)) {
    fail('universe option fate is not recognised')
  }
  if (value.galaxy !== undefined && value.galaxy !== 'classic' && value.galaxy !== 'a') {
    fail('universe option galaxy is not recognised')
  }
  if (value.planets !== undefined && value.planets !== 'ready' && value.planets !== 'forming') {
    fail('universe option planets is not recognised')
  }
  if (value.metals !== undefined && value.metals !== 'off' && value.metals !== 'trace' && value.metals !== 'planets') {
    fail('universe option metals is not recognised')
  }
  for (const key of UNIVERSE_OPTION_KEYS) {
    if (key !== 'planets' && key !== 'metals' && !(key in value)) {
      fail(`universe option ${key} is missing`)
    }
  }
  return value as unknown as UniverseOptions
}

function checkSnapshot(value: unknown): void {
  if (!isObject(value) || value.version !== 1) {
    fail('the saved simulation is not version 1')
  }
  const bodies = value.bodies
  if (!isObject(bodies) || typeof bodies.count !== 'number' || !Number.isInteger(bodies.count) || bodies.count < 0 || bodies.count > LIMITS.maxBodies || !isObject(bodies.arrays)) {
    fail('the saved bodies are not valid')
  }
  for (const column of Object.values(bodies.arrays)) {
    if (!ArrayBuffer.isView(column) || (column as unknown as ArrayLike<number>).length < bodies.count) {
      fail('a saved body column is not valid')
    }
  }
  if (!isObject(value.components) || !isObject(value.scheduler) || !isObject(value.featureState)) {
    fail('the saved components are not valid')
  }
  if (!Array.isArray(value.pending) || !Array.isArray(value.commandLog)) {
    fail('the saved command log is not valid')
  }
  if (typeof value.time !== 'number' || typeof value.rngState !== 'number' || typeof value.steps !== 'number') {
    fail('the saved clock is not valid')
  }
}

export function checkRecord(value: unknown, header: Record<string, unknown>): SaveRecord {
  if (!isObject(value) || !isReadableRecord(value as unknown as SaveRecord)) {
    fail('the universe is incomplete')
  }
  const record = value as unknown as SaveRecord
  if (record.format !== SAVE_FORMAT) {
    fail('the save format is not one this version reads')
  }
  if (typeof record.seed !== 'number' || !Number.isInteger(record.seed) || record.seed < 0 || record.seed > MAX_SEED) {
    fail('the seed is not valid')
  }
  const options = checkOptions(record.options)
  if (record.key !== universeKey(record.seed, optionsAtRules(options, record.rules)) || record.key !== header.key) {
    fail('the universe key does not match its options')
  }
  if (typeof record.savedAt !== 'number' || !Number.isFinite(record.savedAt) || typeof record.steps !== 'number' || !Number.isInteger(record.steps)) {
    fail('the save time is not valid')
  }
  if (typeof record.fingerprint !== 'string' || (record.rules !== undefined && (!Number.isInteger(record.rules) || record.rules < 0))) {
    fail('the rules version is not valid')
  }
  if (!isObject(record.summary)) {
    fail('the summary is missing')
  }
  checkSnapshot(record.snapshot)
  return record
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text)
}

function u32(value: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, value, true)
  return out
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0)
  const out = new Uint8Array(total)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.byteLength
  }
  return out
}

export async function writeUniverseFile(record: SaveRecord): Promise<Uint8Array> {
  const ctx = newEncodeContext()
  const body = encodeTree(record, ctx)
  const header = {
    format: UNIVERSE_FILE_FORMAT,
    version: UNIVERSE_FILE_VERSION,
    fingerprint: record.fingerprint,
    rules: record.rules ?? 1,
    seed: record.seed,
    options: record.options,
    savedAt: record.savedAt,
    key: record.key,
    steps: record.steps,
    summary: record.summary,
    body,
    sections: ctx.table,
  }
  const headerBytes = utf8(JSON.stringify(header))
  const packed = concat([MAGIC, u32(headerBytes.byteLength), headerBytes, ...ctx.chunks])
  return gzipBytes(packed)
}

export async function readUniverseFile(file: Uint8Array): Promise<SaveRecord> {
  if (file.byteLength > MAX_UNIVERSE_FILE_BYTES) {
    fail('the file is larger than 32 MB')
  }
  let raw: Uint8Array
  try {
    raw = await gunzipBytes(file, MAX_UNPACKED_BYTES)
  } catch (error) {
    if (error instanceof CodecError) {
      fail(error.message)
    }
    fail('this is not a Life-Born universe file')
  }
  if (raw.byteLength < 8 || MAGIC.some((byte, i) => raw[i] !== byte)) {
    fail('this is not a Life-Born universe file')
  }
  const headerLength = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(4, true)
  if (8 + headerLength > raw.byteLength) {
    fail('the file header is cut short')
  }
  let header: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + headerLength)))
    if (!isObject(parsed)) {
      fail('the file header is not valid')
    }
    header = parsed
  } catch (error) {
    if (error instanceof UniverseFileError) {
      throw error
    }
    fail('the file header is not valid')
  }
  if (header.format !== UNIVERSE_FILE_FORMAT) {
    fail('this file is not a Life-Born universe')
  }
  if (header.version !== UNIVERSE_FILE_VERSION) {
    fail(`this universe file is version ${String(header.version)}, which this version cannot read`)
  }
  const sectionBytes = raw.subarray(8 + headerLength)
  if (!sectionsOk(header.sections, sectionBytes.byteLength)) {
    fail('the file columns are not valid')
  }
  const table: SectionEntry[] = header.sections
  let body: unknown
  try {
    body = decodeTree(header.body, table, sectionBytes)
  } catch (error) {
    fail(error instanceof Error ? error.message : 'the file body is not valid')
  }
  return checkRecord(body, header)
}
