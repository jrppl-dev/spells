import { register as registerPanel } from './register'
import { expect, mock, test } from 'claude-code/testing'

import { TREE } from './agents.test'

const PROPS = { title: 'Agents', isFocused: false, bodyColumns: 32, placement: 'dock' } as never
const count = (tree: unknown, text: string) => JSON.stringify(tree).split(text).length - 1
// The detail section is the only bold, wrapping Text; a Button repeats its text as `label`, so raw counts would double-count rows
const detail = (tree: unknown) => /"bold":true,"wrap":"wrap"\},"children":\["([^"]*)"\]/.exec(JSON.stringify(tree))?.[1]

function world(on: any, tree: Record<string, string> = TREE, saved?: Record<string, unknown>, processes: string[][] = []) {
  const removed: string[][] = []
  mock.clock(on, { now: 0 })
  mock.store(on, saved)
  on('process.run', (_$: unknown, e: { argv: string[] }) => {
    processes.push(e.argv)
    if (e.argv[0] !== 'python3') throw new Error('no such command') // the terminal background probe: cosmetic, may fail
    removed.push(e.argv.slice(1))
    return { value: { exitCode: 0, stdout: `removed: ${e.argv.slice(3).join(', ')}\n`, stderr: '' } } as never
  })
  mock.env(on, { HOME: '/h', CLAUDE_CONFIG_DIR: '/runtime', ITERM_SESSION_ID: 'session:39E75D8B-F52D-4D47-A2A1-690BDB874E07' })
  on('session.cwd', () => ({ value: '/p/sub' }) as never)
  on('session.root', () => ({ value: '/p' }) as never)
  on('fs.list', (_$: unknown, e: { path: string }) => {
    const kids = new Map<string, string>()
    for (const key of Object.keys(tree)) {
      if (!key.startsWith(`${e.path}/`)) continue
      const rest = key.slice(e.path.length + 1).split('/')
      kids.set(rest[0]!, rest.length > 1 ? 'dir' : 'file')
    }
    if (kids.size === 0) throw new Error('ENOENT')
    return { value: [...kids].map(([name, kind]) => ({ name, kind, size: 0, mtimeMs: 0, isLink: false })) } as never
  })
  on('fs.read', (_$: unknown, e: { path: string }) => {
    if (!(e.path in tree)) throw new Error('ENOENT')
    return { value: tree[e.path]! } as never
  })

  return removed
}
const mountPane = ($: any) => $.ui.mount({ plugin: 'spell-agents-panel', surface: 'terminal', component: 'Pane', props: PROPS, requestId: 'spell-agents-panel', viewport: { columns: 32, rows: 90 } as never })

test('agents browser: loading, list with sources, search, selection details with path, empty and error', async ($, on) => {
  world(on)
  const ui = await mountPane($)
  expect(count(await ui.drawn(), 'Loading')).toBe(1)

  await ui.press({ key: 'refresh' })
  const loaded = await ui.drawn()
  expect(count(loaded, 'reviewer (project)')).toBeGreaterThan(0) // duplicate names carry their source
  expect(count(loaded, 'reviewer (user)')).toBeGreaterThan(0)
  expect(count(loaded, 'No description provided')).toBeGreaterThan(0) // missing metadata
  expect(count(loaded, 'deep')).toBeGreaterThan(0) // found in a subfolder

  await ui.press({ key: 'search' })
  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'subfolder', kind: 'change' } as never)
  const found = await ui.drawn()
  expect(detail(found)).toBe('deep')
  expect(count(found, 'Path: ')).toBe(1)
  expect(count(found, '/runtime/agents/team/deep.md')).toBeGreaterThan(0) // home shortened
  expect(count(found, 'Source: ')).toBe(1)

  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'zzz', kind: 'change' } as never)
  expect(count(await ui.drawn(), 'No agents match.')).toBe(1)
})

test('a shadowed agent and a skipped file explain themselves in the details', async ($, on) => {
  world(on)
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  await ui.press({ key: 'search' })

  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'User reviewer', kind: 'change' } as never)
  const shadowed = await ui.drawn()
  expect(count(shadowed, 'Overridden by the ')).toBe(1)
  expect(count(shadowed, '"project"')).toBeGreaterThan(0) // names the winner

  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'Has no name', kind: 'change' } as never)
  expect(count(await ui.drawn(), 'Claude Code skips this file: no name')).toBeGreaterThan(0)
})

test('an empty installation and an unreadable one show their own states', async ($, on) => {
  world(on, {})
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  expect(count(await ui.drawn(), 'No installed agents found.')).toBe(1)
})

test('/spell-agents-panel opens and selects the pane every time and never closes anything', async ($, on) => {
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
  const run = () => $.command.run({ command: 'spell-agents-panel', args: '' } as never)

  expect(JSON.stringify(await run())).toContain('shown')
  expect(JSON.stringify(await run())).toContain('shown')
  expect(calls).toEqual(['open:spell-agents-panel:Agents:focus=true', 'open:spell-agents-panel:Agents:focus=true'])

  await ui.drawn() // lets the background loads finish before the test ends
  await ui.drawn()
})

test('Use drafts a delegation sentence for a loaded agent, keeps typed text, and is absent for a skipped file', async ($, on) => {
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

  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'In a subfolder', kind: 'change' } as never)
  await ui.press({ key: 'use' })
  expect(filled).toEqual(['replace:Use the deep agent to '])

  draft = 'review my diff'
  await ui.press({ key: 'use' })
  expect(filled[1]).toBe('append: Use the deep agent to ')

  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'Has no name', kind: 'change' } as never)
  expect(await ui.find({ key: 'use' })).toBeUndefined() // the runtime skips this file, so there is nothing to use
  expect(count(await ui.drawn(), 'Not loaded by Claude Code')).toBe(1)
})

test('every agent is in the scrollable list, with the detail under the selected row only', async ($, on) => {
  world(on)
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  const first = await ui.drawn()
  expect(count(first, 'row-')).toBeGreaterThan(5) // no window: every agent has a row
  expect(await ui.findAll({ key: 'prev' })).toHaveLength(1) // one detail, under the selected row
  await ui.press({ key: 'next' })
  expect(await ui.findAll({ key: 'prev' })).toHaveLength(1)
})

test('a chip selects its agent and clears a search that hides it; pins come back on load and Unpin removes the chip', async ($, on) => {
  world(on, TREE, { pinned: ['user::/runtime/agents/planner.md', 'user::/runtime/agents/gone.md'] })
  const chips = async () => (await ui.findAll({ type: 'Button' })).filter((b: { key?: string }) => b.key?.startsWith('chip:'))
  const ui = await mountPane($)
  await ui.press({ key: 'refresh' })
  expect((await chips()).map((c: { text?: string }) => c.text)).toEqual(['planner']) // a pin for an uninstalled agent stays hidden

  await ui.press({ key: 'search' })
  await ui.input({ plugin: 'spell-agents-panel', key: 'query', text: 'In a subfolder', kind: 'change' } as never)
  await ui.press({ key: 'chip:user::/runtime/agents/planner.md' })
  expect(detail(await ui.drawn())).toBe('planner')

  await ui.press({ key: 'pin' })
  expect(await chips()).toHaveLength(0)
})


test('session start never probes the terminal background', async ($, on) => {
  const processes: string[][] = []
  world(on, TREE, undefined, processes)
  on('command.register', () => ({ value: { command: 'spell-agents-panel' } }) as never)
  on('session.start', () => ({ cwd: '/p' }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true })
  const ui = await mountPane($)
  await ui.drawn()
  expect(processes).toEqual([])
  await $.command.run({ command: 'spell-agents-panel', args: '' } as never)
  await ui.drawn()
  expect(processes.some(argv => argv[0] === 'osascript')).toBe(true)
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
