import { expect, test } from 'claude-code/testing'

import { lighten, parseColor, sessionUuid, terminalBackground, toHex } from './terminal'

const UUID = '39E75D8B-F52D-4D47-A2A1-690BDB874E07'

test('only a well-formed iTerm session id yields a uuid', () => {
  expect(sessionUuid(`w0t0p7:${UUID}`)).toBe(UUID)
  expect(sessionUuid(undefined)).toBeUndefined()
  expect(sessionUuid('')).toBeUndefined()
  expect(sessionUuid(`w0t0p7:${UUID}" & (do shell script "x") & "`)).toBeUndefined() // would be spliced into AppleScript
  expect(sessionUuid('w0t0p7:not-a-uuid')).toBeUndefined()
})

test('parses iTerm colors and rejects anything else', () => {
  expect(parseColor('7866, 4844, 11496')).toEqual([7866 / 65535, 4844 / 65535, 11496 / 65535])
  expect(parseColor('0, 0, 0, 65535')).toEqual([0, 0, 0])
  expect(parseColor('not found')).toBeNull()
  expect(parseColor('1, 2')).toBeNull()
  expect(parseColor('70000, 0, 0')).toBeNull()
})

test('converts Display P3 to sRGB and lightens toward white', () => {
  expect(toHex([0, 0, 0])).toBe('#000000')
  expect(toHex([1, 1, 1])).toBe('#ffffff')
  expect(toHex([7866 / 65535, 4844 / 65535, 11496 / 65535])).toBe('#21122e')
  expect(lighten('#000000', 0.5)).toBe('#808080')
  expect(lighten('#ffffff', 0.5)).toBe('#ffffff')
})

test('reads the session background through osascript, and returns nothing when it cannot', async () => {
  const calls: string[][] = []
  const ok = async (argv: string[]) => {
    calls.push(argv)
    return { exitCode: 0, stdout: '7866, 4844, 11496\n' }
  }
  expect(await terminalBackground(`w0t0p7:${UUID}`, ok)).toBe('#21122e')
  expect(calls[0]![0]).toBe('osascript')
  expect(calls[0]![2]).toContain(`unique id of s is "${UUID}"`)

  expect(await terminalBackground(undefined, ok)).toBeUndefined() // not iTerm: no call
  expect(calls).toHaveLength(1)
  expect(await terminalBackground(`w0t0p7:${UUID}`, async () => ({ exitCode: 1, stdout: '' }))).toBeUndefined() // no automation permission
  expect(await terminalBackground(`w0t0p7:${UUID}`, async () => ({ exitCode: 0, stdout: 'not found' }))).toBeUndefined()
  expect(await terminalBackground(`w0t0p7:${UUID}`, async () => { throw new Error('boom') })).toBeUndefined()
})
