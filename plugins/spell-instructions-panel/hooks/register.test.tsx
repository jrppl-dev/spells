import { register as registerObservers } from './register'
import { expect, mock, test } from 'claude-code/testing'

const PROPS = { title: 'Spell instructions', isFocused: false, bodyColumns: 100, placement: 'dock' } as never
const BUNDLE_TEXT = '## core/rules.md\n\nExample rules'.padEnd(11061, 'r')
// The host may replace a large hook output with a preview.
const PREVIEW_TEXT = '<persisted-output>\nPreview: example rules'.padEnd(1989, 'r')
const REMINDER = 'Reply in caveman voice.'
const COMPOSE = { model: 'm', promptModel: 'm', surfaces: [], tools: ['Bash', 'Read'], outputStyle: { name: 'Senior', isKeepingCodingInstructions: true }, traits: [] }
const text = (tree: unknown) => JSON.stringify(tree)

// Engine nouns the mod reads; the hooks registered here sit beneath the mod and stand for Claude Code and the settings hooks
function world(on: any, saved?: Record<string, unknown>, writes?: unknown[]) {
  const opened: string[] = []
  mock.env(on, { HOME: '/h', CLAUDE_CONFIG_DIR: '/runtime' })
  if (writes) {
    on('store.get', () => ({ value: undefined }) as never)
    on('store.set', (_$: unknown, e: unknown) => { writes.push(e); return { value: undefined } as never })
  } else mock.store(on, saved)
  on('command.register', () => ({ value: { command: 'spell-instructions-panel' } }) as never)
  on('ui.open', (_$: unknown, e: { id: string }) => { opened.push(e.id); return { value: { isPlaced: true } } as never })
  on('ui.close', () => ({ value: undefined }) as never)
  on('process.run', () => { throw new Error('diagnostics must not run subprocesses') })
  on('fs.read', () => ({ value: 'nested rules' }) as never)
  on('session.start', (_$: unknown, e: { cwd: string }) => ({ cwd: e.cwd }) as never)
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: 45000, window: 200000, percent: 22 } } }) as never)
  on('classic.SessionStart', () => ({ additionalContext: [BUNDLE_TEXT] }) as never)
  on('classic.UserPromptSubmit', () => ({ additionalContext: [REMINDER] }) as never)
  on('classic.InstructionsLoaded', () => ({}) as never)
  on('prompt.context', (_$: unknown, e: unknown) => e as never)
  on('prompt.attachment', (_$: unknown, e: { text: string }) => ({ text: e.text }) as never)
  on('prompt.compose', () => ({ sections: [{ id: 'intro', scope: 'shared', text: 'x'.repeat(500) }, { id: 'output_style', scope: 'session', text: 'y'.repeat(2600) }] }) as never)
  on('tool.call', () => ({ result: {}, text: 'skill body' }) as never)
  on('turn.complete', (_$: unknown, e: { answer: string }) => ({ text: e.answer }) as never)

  return opened
}

async function firstPrompt($: any, bundleSent: string) {
  await $.session.start({ cwd: '/h/p', surface: 'terminal', isInteractive: true })
  await $.classic.SessionStart({ source: 'startup' })
  await $.classic.UserPromptSubmit({ prompt: 'hi' })
  await $.prompt.compose(COMPOSE)
  await $.prompt.context({ blocks: [{ name: 'claudeMd', text: 'c'.repeat(1500) }, { name: 'currentDate', text: 'Today is x' }], instructionFiles: [
    { path: '/h/p/CLAUDE.md', kind: 'project', content: '@AGENTS.md' },
    { path: '/h/p/AGENTS.md', kind: 'project', content: 'rules', parent: '/h/p/CLAUDE.md' },
  ] })
  await $.prompt.attachment({ type: 'hook_additional_context', text: bundleSent, origin: { kind: 'hook', event: 'SessionStart' } })
  await $.prompt.attachment({ type: 'hook_additional_context', text: REMINDER, origin: { kind: 'hook', event: 'UserPromptSubmit' } })
  await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
}

const mountPane = ($: any) => $.ui.mount({ plugin: 'spell-instructions-panel', surface: 'terminal', component: 'Pane', props: PROPS, requestId: 'spell-instructions-panel', viewport: { columns: 100, rows: 80 } as never })
const mountBand = ($: any) => $.ui.mount({ plugin: 'spell-instructions-panel', surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isRunning: false } as never })

test('observed context is measured while hook text is omitted from the pane', async ($, on) => {
  world(on)
  await firstPrompt($, PREVIEW_TEXT)
  await $.command.run({ command: 'spell-instructions-panel', args: 'on' } as never)

  const ui = await mountPane($)
  const pane = text(await ui.drawn())
  for (const expected of [
    'prompt #1 of 1',
    '✓ UserPromptSubmit hooks: 1 text(s) delivered',
    'Loaded with this prompt: 4 items, 3,522 chars',
    '   1,989  injected: hook_additional_context (hook SessionStart)',
    '   1,500  context block: claudeMd (engine)',
    'System prompt changed here: 2 sections, 3,100 chars, style Senior, 2 tools',
    '   2,600  output_style (session)',
    'AGENTS.md  (5 chars, project, @import from CLAUDE.md)',
    'After this prompt: ~45,000 of 200,000 (22%), local estimate',
  ]) expect([expected, pane.includes(expected)]).toEqual([expected, true])

  await ui.press({ key: 'prev' })
  const start = text(await ui.drawn())
  expect(start.includes('session start of 1')).toBe(true)
  expect(start.includes('[text omitted]')).toBe(true)
  expect(start.includes('Example rules')).toBe(false)
  await ui.unmount()

  expect(text(await (await mountBand($)).drawn()).includes('spell-instructions-panel #1: 4 loaded, 3,522 chars · ✓ checks pass')).toBe(true)
})

test('hook answers pass through unchanged and delivery is reported', async ($, on) => {
  world(on, { isOn: true })
  await $.session.start({ cwd: '/h/p', surface: 'terminal', isInteractive: true })
  expect((await $.classic.SessionStart({ source: 'startup' } as never)).additionalContext).toEqual([BUNDLE_TEXT])
  expect((await $.classic.UserPromptSubmit({ prompt: 'hi' } as never)).additionalContext).toEqual([REMINDER])
  expect((await $.prompt.attachment({ type: 'hook_additional_context', text: BUNDLE_TEXT, origin: { kind: 'hook', event: 'SessionStart' } } as never)).text).toBe(BUNDLE_TEXT)
  await $.prompt.attachment({ type: 'hook_additional_context', text: REMINDER, origin: { kind: 'hook', event: 'UserPromptSubmit' } } as never)
  const band = text(await (await mountBand($)).drawn())
  expect(band.includes('✓ checks pass')).toBe(true)
})

test('the second prompt shows only what it added, and the system prompt as unchanged', async ($, on) => {
  world(on, { isOn: true })
  await firstPrompt($, BUNDLE_TEXT)
  await $.classic.UserPromptSubmit({ prompt: 'again' } as never)
  await $.prompt.compose(COMPOSE as never)
  await $.prompt.attachment({ type: 'hook_additional_context', text: REMINDER, origin: { kind: 'hook', event: 'UserPromptSubmit' } } as never)
  await $.tool.call({ tool: 'Skill', skill: 'tdd' } as never)

  const pane = text(await (await mountPane($)).drawn())
  expect(pane.includes('prompt #2 of 2')).toBe(true)
  expect(pane.includes('System prompt unchanged since #1')).toBe(true)
  expect(pane.includes('      10  skill: tdd (Skill tool result)')).toBe(true)
  expect(pane.includes('Loaded with this prompt: 2 items')).toBe(true)
})

test('off by default: no band, no pane, and a bad argument gets the usage line', async ($, on) => {
  const opened = world(on)
  await $.session.start({ cwd: '/h/p', surface: 'terminal', isInteractive: true })
  await $.classic.UserPromptSubmit({ prompt: 'hi' } as never)
  expect(text(await (await mountBand($)).drawn()).includes('spell-instructions-panel')).toBe(false)
  expect(opened).toEqual([])
  expect((await $.command.run({ command: 'spell-instructions-panel', args: 'maybe' } as never)).text?.startsWith('Usage')).toBe(true)
})

test('a saved on reopens the pane at session start', async ($, on) => {
  const opened = world(on, { isOn: true })
  await $.session.start({ cwd: '/h/p', surface: 'terminal', isInteractive: true })
  expect(opened).toEqual(['spell-instructions-panel'])
})


test('only the on/off preference is persisted, never observed prompt text', async ($, on) => {
  const writes: unknown[] = []
  world(on, undefined, writes)
  await firstPrompt($, 'PRIVATE_PROMPT_SENTINEL')
  await $.command.run({ command: 'spell-instructions-panel', args: 'on' } as never)
  expect(JSON.stringify(writes).includes('PRIVATE_PROMPT_SENTINEL')).toBe(false)
  expect(JSON.stringify(await (await mountPane($)).drawn()).includes('PRIVATE_PROMPT_SENTINEL')).toBe(false)
})

// Invoke the registered observer directly so object identity is checked before host serialization.
const observationCases = [
  ['session.start', { cwd: '/p' }, { cwd: '/p' }],
  ['classic.SessionStart', {}, { additionalContext: ['rules'] }],
  ['classic.UserPromptSubmit', {}, { additionalContext: ['rules'] }],
  ['prompt.attachment', { type: 'context', origin: { kind: 'engine' } }, { text: 'rules' }],
  ['prompt.compose', COMPOSE, { sections: [] }],
  ['prompt.context', {}, { blocks: [], instructionFiles: [] }],
  ['classic.InstructionsLoaded', { file_path: '/p/CLAUDE.md', load_reason: 'session_start', memory_type: 'Project' }, {}],
  ['tool.call', { skill: 'example' }, { text: 'rules', result: {} }],
  ['turn.complete', {}, { text: 'done' }],
] as const

for (const [event, input, expected] of observationCases) {
  test(`${event}: observation failure returns the identical downstream result`, async () => {
    let handler: any
    registerObservers(((name: string, ...args: any[]) => {
      if (name === event) handler = args.at(-1)
    }) as never, undefined as never)
    let failures = 0
    const fail = async () => { failures++; throw new Error('observation unavailable') }
    const engine = {
      state: { get: fail, set: fail },
      command: { register: fail },
      fs: { read: async () => 'rules' },
      session: { usage: fail },
    }
    const result = await handler(engine, input, async () => expected)
    expect(failures).toBeGreaterThan(0)
    expect(result).toBe(expected)
  })
}
