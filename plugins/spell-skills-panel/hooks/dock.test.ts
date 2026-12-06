import { register as registerPanel } from './register'
import { expect, mock, test } from 'claude-code/testing'

import { TREE } from './skills.test'

const PROPS = { title: 'Skills', isFocused: false, bodyColumns: 32, placement: 'dock' } as never
const count = (tree: unknown, text: string) => JSON.stringify(tree).split(text).length - 1
// The detail section is the only bold, wrapping Text; a Button repeats its text as `label`, so raw counts would double-count rows
const detail = (tree: unknown) => /"bold":true,"wrap":"wrap"\},"children":\["([^"]*)"\]/.exec(JSON.stringify(tree))?.[1]

// Wires the engine nouns the mod reads: filesystem, env, session, store, clock and the curl calls
function world(on: any, saved?: Record<string, unknown>) {
  const calls: { fetched: string[]; opened: string[]; removed: string[][] } = { fetched: [], opened: [], removed: [] }
  mock.clock(on, { now: Date.parse('2026-10-14T10:00:00Z') })
  mock.env(on, { HOME: '/h', CLAUDE_CONFIG_DIR: '/runtime', ITERM_SESSION_ID: 'session:39E75D8B-F52D-4D47-A2A1-690BDB874E07' })
  mock.store(on, saved)
  on('session.cwd', () => ({ value: '/p' }) as never)
  on('session.root', () => ({ value: '/p' }) as never)
  on('fs.list', (_$: unknown, e: { path: string }) => {
    const names = new Set(Object.keys(TREE).filter(k => k.startsWith(`${e.path}/`)).map(k => k.slice(e.path.length + 1).split('/')[0]!))
    if (names.size === 0) throw new Error('ENOENT')
    return { value: [...names].map(name => ({ name, kind: 'directory', size: 0, mtimeMs: 0, isLink: false })) } as never
  })
  on('fs.read', (_$: unknown, e: { path: string }) => {
    if (!(e.path in TREE)) throw new Error('ENOENT')
    return { value: TREE[e.path]! } as never
  })
  on('process.run', (_$: unknown, e: { argv: string[] }) => {
    if (e.argv[0] === 'python3') {
      calls.removed.push(e.argv.slice(1))
      return { value: { exitCode: 0, stdout: `removed: ${e.argv.slice(2).join(', ')}\n`, stderr: '' } } as never
    }
    if (e.argv[0] === 'open') {
      calls.opened.push(e.argv[1]!)
      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    }
    const url = e.argv[e.argv.length - 1]!
    calls.fetched.push(url)
    throw new Error('unexpected background subprocess')
  })

  return calls
}

const mountPane = ($: any) => $.ui.mount({ plugin: 'spell-skills-panel', surface: 'terminal', component: 'Pane', props: PROPS, requestId: 'spell-skills-panel', viewport: { columns: 32, rows: 90 } as never })

test('skills browser: discovers without fetching metadata, searches, selects, opens GitHub only for sourced skills', async ($, on) => {
  const calls = world(on)
  const ui = await mountPane($)
  expect(count(await ui.drawn(), 'Loading')).toBe(1)

  await ui.press({ key: 'refresh' })
  const loaded = await ui.drawn()
  expect(calls.fetched).toEqual([])
  expect(count(loaded, 'shared (project)')).toBeGreaterThan(0) // duplicate names carry their source
  expect(count(loaded, 'shared (user)')).toBeGreaterThan(0)

  await ui.press({ key: 'refresh' }) // refresh remains local
  expect(calls.fetched).toHaveLength(0)

  // select a skill with a GitHub source: the action is offered and opens the resolved URL
  await ui.input({ plugin: 'spell-skills-panel', key: 'query', text: 'x', kind: 'change' } as never).catch(() => undefined)
  await ui.press({ key: 'search' })
  await ui.input({ plugin: 'spell-skills-panel', key: 'query', text: 'brainstorming', kind: 'change' } as never)
  const found = await ui.drawn()
  expect(detail(found)).toBe('superpowers:brainstorming')
  await ui.press({ key: 'github' })
  expect(calls.opened).toEqual(['https://github.com/obra/superpowers'])

  // a local skill has no GitHub action and shows a dash
  await ui.input({ plugin: 'spell-skills-panel', key: 'query', text: 'proj-only', kind: 'change' } as never)
  const local = await ui.drawn()
  expect(detail(local)).toBe('proj-only')
  expect(await ui.find({ key: 'github' })).toBeUndefined()
  expect(count(local, 'No GitHub source')).toBe(1)

  await ui.input({ plugin: 'spell-skills-panel', key: 'query', text: 'zzz', kind: 'change' } as never)
  expect(count(await ui.drawn(), 'No skills match.')).toBe(1)
})


test('/spell-skills-panel opens and selects the pane, every time, and never closes anything', async ($, on) => {
  const calls: string[] = []
  world(on)
  on('ui.close', (_$: unknown, e: { id: string }) => {
    calls.push(`close:${e.id}`)
    return { value: undefined } as never
  })
  on('ui.open', (_$: unknown, e: { id: string; focus?: boolean; title?: string }) => {
    calls.push(`open:${e.id}:${e.title}:focus=${e.focus === true}`)
    return { value: { isPlaced: true } } as never
  })
  const ui = await mountPane($)
  const run = () => $.command.run({ command: 'spell-skills-panel', args: '' } as never)

  expect(JSON.stringify(await run())).toContain('shown')
  expect(JSON.stringify(await run())).toContain('shown') // already open: selects again instead of closing
  expect(calls).toEqual(['open:spell-skills-panel:Skills:focus=true', 'open:spell-skills-panel:Skills:focus=true'])

  await ui.drawn() // lets the background loads finish before the test ends
  await ui.drawn()
})

test('Use drafts the slash command in the prompt without sending it, and keeps text already typed', async ($, on) => {
  world(on)
  let draft = ''
  const filled: string[] = []
  on('prompt.read', () => ({ value: { text: draft, cursor: draft.length } }) as never)
  on('prompt.fill', (_$: unknown, e: { text: string; mode: string }) => {
    filled.push(`${e.mode}:${e.text}`)
    return { isFilled: true } as never
  })
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  await ui.press({ key: 'search' })
  await ui.input({ plugin: 'spell-skills-panel', key: 'query', text: 'brainstorming', kind: 'change' } as never)

  await ui.press({ key: 'use' })
  expect(filled).toEqual(['replace:/superpowers:brainstorming '])

  draft = 'fix the login bug'
  await ui.press({ key: 'use' })
  expect(filled[1]).toBe('append: /superpowers:brainstorming ') // after what was typed, never over it
})

test('every skill is in the scrollable list, with the detail under the selected row only', async ($, on) => {
  world(on)
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  expect(await ui.findAll({ key: 'use' })).toHaveLength(1)
  for (let n = 0; n < 6; n++) await ui.press({ key: 'next' })
  expect(await ui.findAll({ key: 'use' })).toHaveLength(1)
  expect(detail(await ui.drawn())).toBe('superpowers:brainstorming') // last in name order after six steps from the first
})

test('a chip selects its skill and clears a search that hides it, without drafting anything; Unpin removes the chip', async ($, on) => {
  world(on)
  const filled: string[] = []
  on('prompt.fill', (_$: unknown, e: { text: string }) => {
    filled.push(e.text)
    return { isFilled: true } as never
  })
  const chips = async () => (await ui.findAll({ type: 'Button' })).filter((b: { key?: string }) => b.key?.startsWith('chip:'))
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  for (let n = 0; n < 6; n++) await ui.press({ key: 'next' })
  await ui.press({ key: 'pin' })
  expect((await ui.find({ key: 'pin' }))?.text).toBe('Unpin')

  await ui.press({ key: 'search' })
  await ui.input({ plugin: 'spell-skills-panel', key: 'query', text: 'proj-only', kind: 'change' } as never)
  const [chip, ...rest] = await chips()
  expect(rest).toHaveLength(0)
  await ui.press({ key: chip.key! })
  expect(detail(await ui.drawn())).toBe('superpowers:brainstorming')
  expect(await ui.find({ type: 'Button', text: /✕ clear/ })).toBeUndefined()
  expect(filled).toEqual([])

  await ui.press({ key: 'pin' })
  expect(await chips()).toHaveLength(0)
})

test('saved pins come back on load; a pin for an uninstalled skill stays hidden', async ($, on) => {
  world(on, { pinned: ['plugin:superpowers@official:/c/sp/brainstorming', 'plugin:gone@x:/c/gone/old'] })
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  const chips = (await ui.findAll({ type: 'Button' })).filter((b: { key?: string }) => b.key?.startsWith('chip:'))
  expect(chips.map((c: { text?: string }) => c.text)).toEqual(['superpowers:brainstorming'])
})


test('session start never probes the terminal background', async ($, on) => {
  const calls = world(on)
  on('command.register', () => ({ value: { command: 'spell-skills-panel' } }) as never)
  on('session.start', () => ({ cwd: '/p' }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true })
  const ui = await mountPane($)
  await ui.drawn()
  expect(calls.fetched).toEqual([])
  await $.command.run({ command: 'spell-skills-panel', args: '' } as never)
  await ui.drawn()
  expect(calls.fetched.length).toBeGreaterThan(0)
})


test('startup registration failure preserves the downstream result and runs after next', async () => {
  let handler: any
  registerPanel(((event: string, ...args: any[]) => {
    if (event === 'session.start') handler = args.at(-1)
  }) as never, undefined as never)
  const order: string[] = []
  const expected = { cwd: '/p' }
  const engine = { command: { register: async () => {
    order.push('register')
    throw new Error('registration unavailable')
  } } }
  const actual = await handler(engine, { cwd: '/p' }, async () => {
    order.push('next')
    return expected
  })
  expect(order).toEqual(['next', 'register'])
  expect(actual).toBe(expected)
})
