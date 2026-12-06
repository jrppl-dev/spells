import type { Breakdown, HookOutput, Item, PromptRecord, SystemPrompt, TokenRow, Usage } from '../types'
import { count } from './tree'

const MAX_RECORDS = 100
const TOP_ITEMS = 15

export type Check = { isOk: boolean | null; text: string }

const lastIndex = (records: PromptRecord[]) => records.at(-1)?.index ?? -1
const blank = (index: number): PromptRecord => ({ index, items: [], hookOutputs: [], system: null, usage: null })

export function openRecord(records: PromptRecord[]): PromptRecord[] {
  return [...records, blank(lastIndex(records) + 1)].slice(-MAX_RECORDS)
}

// Everything lands on the newest record; before any prompt that is the session start (#0)
function onLast(records: PromptRecord[], change: (record: PromptRecord) => PromptRecord): PromptRecord[] {
  const list = records.length === 0 ? [blank(0)] : records
  const last = list.at(-1) as PromptRecord

  return [...list.slice(0, -1), change(last)]
}

export const addItems = (records: PromptRecord[], items: Item[]) => onLast(records, r => ({ ...r, items: [...r.items, ...items] }))
export const addHookOutputs = (records: PromptRecord[], outputs: HookOutput[]) => onLast(records, r => ({ ...r, hookOutputs: [...r.hookOutputs, ...outputs] }))
export const setUsage = (records: PromptRecord[], usage: Usage) => onLast(records, r => ({ ...r, usage }))
// The system prompt is kept on a record only when it differs from the one before, so a change shows where it happened
export const setSystem = (records: PromptRecord[], system: SystemPrompt, previous: SystemPrompt | null) =>
  previous?.signature === system.signature ? records : onLast(records, r => ({ ...r, system }))

export function systemPrompt(input: { model: string; outputStyle: { name: string } | null; tools: readonly string[] }, sections: readonly { id: string; scope: string; text: string }[]): SystemPrompt {
  const measured = sections.map(section => ({ id: section.id, scope: section.scope, chars: section.text.length }))

  const style = input.outputStyle?.name ?? 'default'

  return {
    model: input.model,
    outputStyle: style,
    tools: input.tools.length,
    sections: measured,
    signature: [input.model, style, ...measured.map(s => `${s.id}:${s.chars}`)].join('|'),
  }
}

export const charsOf = (items: Item[]) => items.reduce((sum, item) => sum + item.chars, 0)

export function itemLine(item: Item): string {
  const dropped = item.isDropped ? ', dropped before sending' : ''

  return `${count(item.chars).padStart(8)}  ${item.kind}: ${item.name} (${item.origin}${dropped})`
}

// What should have loaded against what reached the model, for the record at `index`
export function checks(records: PromptRecord[], index: number): Check[] {
  const upTo = records.filter(r => r.index <= index)
  const record = records.find(r => r.index === index)
  const isLatest = index === lastIndex(records)
  const result: Check[] = []

  if (record) {
    const later = records.filter(r => r.index >= index).flatMap(r => r.items)
    for (const event of new Set(record.hookOutputs.map(output => output.event))) {
      const expected = record.hookOutputs.filter(output => output.event === event).length
      const delivered = later.filter(item => item.origin === `hook ${event}`).length
      if (delivered < expected) {
        result.push({ isOk: isLatest ? null : false, text: `${event} hooks: ${expected} text(s) returned, ${delivered} delivered${isLatest ? ' so far' : ''}` })
      } else {
        result.push({ isOk: true, text: `${event} hooks: ${expected} text(s) delivered` })
      }
    }
    const dropped = record.items.filter(item => item.isDropped)
    if (dropped.length > 0) result.push({ isOk: false, text: `${dropped.length} injected message(s) dropped by a plugin: ${dropped.map(i => i.name).join(', ')}` })
  }

  return result
}

export function bandLine(record: PromptRecord, found: Check[]): string {
  const failing = found.filter(check => check.isOk === false).length
  const status = failing > 0 ? `✗ ${failing} check(s) failing` : found.some(check => check.isOk === null) ? '… checks pending' : '✓ checks pass'
  const tokens = record.usage?.tokens ? ` · context ~${count(record.usage.tokens)} tokens` : ''

  return `spell-instructions-panel #${record.index}: ${record.items.length} loaded, ${count(charsOf(record.items))} chars · ${status}${tokens}`
}

type RawBreakdown = {
  categories: readonly { name: string; tokens: number; kind: string }[]
  totalTokens: number
  maxTokens: number
  memoryFiles: readonly { path: string; tokens: number }[]
  mcpTools: readonly { name: string; serverName: string; tokens: number; isLoaded: boolean }[]
  agents: readonly { agentType: string; tokens: number }[]
  skills?: { skillFrontmatter: readonly { name: string; tokens: number }[] }
}

// The /context figures, ranked: categories that occupy the window, then the largest single items
export function tokenBreakdown(index: number, raw: RawBreakdown): Breakdown {
  const byTokens = (a: TokenRow, b: TokenRow) => b.tokens - a.tokens
  const items: TokenRow[] = [
    ...raw.memoryFiles.map(f => ({ group: 'memory file', name: f.path, tokens: f.tokens })),
    ...raw.mcpTools.filter(t => t.isLoaded).map(t => ({ group: `mcp ${t.serverName}`, name: t.name, tokens: t.tokens })),
    ...raw.agents.map(a => ({ group: 'agent', name: a.agentType, tokens: a.tokens })),
    ...(raw.skills?.skillFrontmatter ?? []).map(s => ({ group: 'skill listing', name: s.name, tokens: s.tokens })),
  ]

  return {
    index,
    total: raw.totalTokens,
    max: raw.maxTokens,
    categories: raw.categories.filter(c => c.kind === 'used').map(c => ({ group: 'category', name: c.name, tokens: c.tokens })).sort(byTokens),
    items: items.sort(byTokens).slice(0, TOP_ITEMS),
  }
}
