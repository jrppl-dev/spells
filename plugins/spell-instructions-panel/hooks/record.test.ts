import { expect, test } from 'claude-code/testing'

import type { PromptRecord } from '../types'
import { addHookOutputs, addItems, bandLine, checks, openRecord, setSystem, systemPrompt, tokenBreakdown } from './record'

const bundleOutput = { event: 'SessionStart', chars: 11136 }
const reminderOutput = { event: 'UserPromptSubmit', chars: 93 }
const sentBundle = (chars: number) => ({ kind: 'injected', name: 'hook_additional_context', origin: 'hook SessionStart', chars })
const sentReminder = { kind: 'injected', name: 'hook_additional_context', origin: 'hook UserPromptSubmit', chars: 93 }

// Session start returns the bundle; prompt #1 opens and gets the injected messages
function session(bundleSent: number): PromptRecord[] {
  const started = addHookOutputs([], [bundleOutput])
  const prompted = addHookOutputs(openRecord(started), [reminderOutput])

  return addItems(prompted, [sentBundle(bundleSent), sentReminder])
}

const texts = (list: { text: string }[]) => list.map(c => c.text)




test('an undelivered hook text is pending on the latest prompt and fails once a later prompt exists', () => {
  const pending = addHookOutputs(openRecord(addItems(addHookOutputs([], [bundleOutput]), [sentBundle(11136)])), [reminderOutput])
  expect(checks(pending, 1).find(c => c.text.startsWith('UserPromptSubmit'))?.isOk).toBe(null)
  const later = openRecord(pending)
  expect(checks(later, 1).find(c => c.text.startsWith('UserPromptSubmit'))?.isOk).toBe(false)
})

test('a dropped message fails delivery checks and the band counts it', () => {
  const list = addItems(session(11136), [{ kind: 'injected', name: 'todo_reminder', origin: 'engine', chars: 0, isDropped: true }])
  const found = checks(list, 1)
  expect(found.filter(c => c.isOk === false).length).toBe(1)
  const record = list.at(-1) as PromptRecord
  expect(bandLine(record, found)).toBe('spell-instructions-panel #1: 3 loaded, 11,229 chars · ✗ 1 check(s) failing')
})

test('the system prompt is kept on a record only when it changed', () => {
  const sections = [{ id: 'intro', scope: 'shared', text: 'abc' }, { id: 'style', scope: 'session', text: 'senior' }]
  const first = systemPrompt({ model: 'm', outputStyle: { name: 'Senior' }, tools: ['Bash', 'Read'] }, sections)
  expect(first.sections).toEqual([{ id: 'intro', scope: 'shared', chars: 3 }, { id: 'style', scope: 'session', chars: 6 }])
  const records = setSystem(openRecord([]), first, null)
  expect(records.at(-1)?.system?.tools).toBe(2)
  const again = setSystem(openRecord(records), systemPrompt({ model: 'm', outputStyle: { name: 'Senior' }, tools: [] }, sections), first)
  expect(again.at(-1)?.system).toBe(null)
  expect(systemPrompt({ model: 'm', outputStyle: null, tools: [] }, []).outputStyle).toBe('default')
})

test('tokenBreakdown ranks used categories and the largest items', () => {
  const result = tokenBreakdown(3, {
    categories: [{ name: 'Free space', tokens: 900, kind: 'free' }, { name: 'System tools', tokens: 12000, kind: 'used' }, { name: 'Memory files', tokens: 800, kind: 'used' }],
    totalTokens: 40000, maxTokens: 200000,
    memoryFiles: [{ path: '/h/CLAUDE.md', tokens: 150 }],
    mcpTools: [{ name: 'search', serverName: 'jira', tokens: 400, isLoaded: true }, { name: 'idle', serverName: 'jira', tokens: 999, isLoaded: false }],
    agents: [{ agentType: 'Explore', tokens: 90 }],
    skills: { skillFrontmatter: [{ name: 'impeccable', tokens: 700 }] },
  })
  expect(result.categories.map(c => c.name)).toEqual(['System tools', 'Memory files'])
  expect(result.items.map(i => i.name)).toEqual(['impeccable', 'search', '/h/CLAUDE.md', 'Explore'])
})
