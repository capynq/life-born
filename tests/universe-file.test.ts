import { describe, expect, test } from 'bun:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import { deserialize, serialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { universeKey, withoutRemovedOptions, type SaveRecord } from '../src/save/format'
import { MAX_UNIVERSE_FILE_BYTES, readUniverseFile, UniverseFileError, writeUniverseFile } from '../src/save/universeFile'

const FIXTURE = new URL('./fixtures/save-f4c5694.v8.gz', import.meta.url).pathname

function fixtureRecord(): SaveRecord {
  return deserialize(gunzipSync(readFileSync(FIXTURE))) as SaveRecord
}

function repack(file: Uint8Array, mutate: (header: Record<string, unknown>) => void): Uint8Array {
  const raw = gunzipSync(file)
  const length = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + length))) as Record<string, unknown>
  mutate(header)
  const headerBytes = new TextEncoder().encode(JSON.stringify(header))
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, headerBytes.byteLength, true)
  const packed = new Uint8Array(8 + headerBytes.byteLength + raw.byteLength - 8 - length)
  packed.set(raw.subarray(0, 4), 0)
  packed.set(size, 4)
  packed.set(headerBytes, 8)
  packed.set(raw.subarray(8 + length), 8 + headerBytes.byteLength)
  return new Uint8Array(gzipSync(packed))
}

async function rejection(file: Uint8Array): Promise<string> {
  try {
    await readUniverseFile(file)
  } catch (error) {
    expect(error).toBeInstanceOf(UniverseFileError)
    return (error as Error).message
  }
  throw new Error('expected the file to be rejected')
}

describe('universe files', () => {
  test('an export and import round trip leaves the snapshot byte-equal', async () => {
    const record = fixtureRecord()
    const file = await writeUniverseFile(record)
    const back = await readUniverseFile(file)
    expect(serialize(back.snapshot)).toEqual(serialize(record.snapshot))
    expect(serialize(back.page)).toEqual(serialize(record.page))
    expect(back.key).toBe(record.key)
    expect(back.options).toEqual(record.options)
    expect(back.host).toEqual(record.host)
    expect(file.byteLength).toBeLessThan(MAX_UNIVERSE_FILE_BYTES)
  })

  test('garbage bytes are rejected', async () => {
    expect(await rejection(gzipSync(new TextEncoder().encode('not a universe')))).toBe('this is not a Life-Born universe file')
    expect(await rejection(new TextEncoder().encode('plain text'))).toBe('this is not a Life-Born universe file')
  })

  test('a wrong format id is rejected', async () => {
    const file = await writeUniverseFile(fixtureRecord())
    expect(await rejection(repack(file, (header) => (header.format = 'some-other-app')))).toBe('this file is not a Life-Born universe')
  })

  test('a version this build cannot read is rejected', async () => {
    const file = await writeUniverseFile(fixtureRecord())
    expect(await rejection(repack(file, (header) => (header.version = 2)))).toContain('version 2')
  })

  test('a key that does not match its options is rejected', async () => {
    const file = await writeUniverseFile(fixtureRecord())
    expect(await rejection(repack(file, (header) => (header.key = '999.00000000')))).toBe('the universe key does not match its options')
  })

  test('a file saved while the switches existed (galaxy classic, no rules field) is accepted under its key', async () => {
    const record = fixtureRecord()
    expect((record.options as unknown as { galaxy: string }).galaxy).toBe('classic')
    expect(record.key).toBe(universeKey(record.seed, withoutRemovedOptions(record.options)))
    const back = await readUniverseFile(await writeUniverseFile(record))
    expect(back.key).toBe(record.key)
  })

  test('a file made with a removed switch off its default keeps its own key', async () => {
    const record = fixtureRecord()
    const switched = { ...record, key: '2.c12345678', options: { ...record.options, halos: true } }
    expect((await readUniverseFile(await writeUniverseFile(switched))).key).toBe('2.c12345678')
  })

  test('a file of the legacy universe is refused with a reason', async () => {
    const record = fixtureRecord()
    const legacy = { ...record, key: '2.e27414f3', options: { ...record.options, cosmos: false } }
    expect(await rejection(await writeUniverseFile(legacy))).toContain('old, non-expanding')
  })

  test('a file over 32 mb is rejected before it is read', async () => {
    const big = new Uint8Array(MAX_UNIVERSE_FILE_BYTES + 1)
    expect(await rejection(big)).toBe('the file is larger than 32 MB')
  })
})
