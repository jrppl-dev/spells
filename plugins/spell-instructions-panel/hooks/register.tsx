import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, Register } from 'claude-code'

import type { Breakdown, HookOutput, LoadedFile, PromptRecord, SystemPrompt } from '../types'
import { addHookOutputs, addItems, bandLine, charsOf, checks, itemLine, openRecord, setSystem, setUsage, systemPrompt, tokenBreakdown } from './record'
import { count, displayParts, drawTree, fileLabel, mergeFiles } from './tree'

const PLUGIN = 'spell-instructions-panel'
const PANE = 'spell-instructions-panel'
const TITLE = 'Spell instructions'
const MARK = { true: '✓', false: '✗', null: '…' } as const

const isOn = atom({ plugin: 'spell-instructions-panel', key: 'isOn' } as const, false)
const records = atom({ plugin: 'spell-instructions-panel', key: 'records' } as const, [] as PromptRecord[])
const viewing = atom({ plugin: 'spell-instructions-panel', key: 'viewing' } as const, null)
const lastSystem = atom({ plugin: 'spell-instructions-panel', key: 'lastSystem' } as const, null)
const files = atom({ plugin: 'spell-instructions-panel', key: 'files' } as const, [] as LoadedFile[])
const breakdown = atom({ plugin: 'spell-instructions-panel', key: 'breakdown' } as const, null)

const home = async ($: Engine) => (await $.env.get('HOME')) ?? ''

const hookOutputs = (event: string, texts: readonly string[] | undefined): HookOutput[] =>
  (texts ?? []).map(text => ({ event, chars: text.length }))

// The full count calls the token-count API, so it runs only on request
async function countTokens($: Engine) {
  try {
    const usage = await $.session.usage({ breakdown: 'full' })
    const raw = usage.context.breakdown
    if (!raw) throw new Error('no breakdown returned (no session bound)')
    const index = (await read($, records)).at(-1)?.index ?? 0
    await update($, breakdown, () => tokenBreakdown(index, raw))
  } catch (err) {
    $.ui.toast(`Token count failed: ${(err as Error).message}`)
  }
}

async function setOn($: Engine, on: boolean) {
  await update($, isOn, () => on)
  await $.store.set('isOn', on)
  if (on) {
    await $.ui.open({ id: PANE, title: TITLE, focus: true })
  } else {
    await $.ui.close({ id: PANE })
  }
}

// Every hook here observes and returns what the chain beneath produced, unchanged: nothing the mod sees reaches the model
export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    try {
      await $.command.register({ name: PLUGIN, description: 'What each prompt loaded into the context, with checks: /spell-instructions-panel [on|off]' })
      const saved = await $.store.get('isOn')
      await update($, isOn, () => saved === true)
      if (saved === true) {
        await $.ui.open({ id: PANE, title: TITLE })
      }
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  on('command.run', { command: PLUGIN }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg !== '' && arg !== 'on' && arg !== 'off') return { text: 'Usage: /spell-instructions-panel [on|off] (no argument toggles)' }
    const turnOn = arg === '' ? !(await read($, isOn)) : arg === 'on'
    await setOn($, turnOn)

    return { text: turnOn ? 'Spell instructions on: pane opened, one line per prompt above the input.' : 'Spell instructions off.' }
  })

  // Settings hooks run beneath every hooks module, so their joined raw answer is here, before Claude Code caps or files it
  on('classic.SessionStart', async ($, e, next) => {
    const result = await next(e)
    try {
      await update($, records, list => addHookOutputs(list, hookOutputs('SessionStart', result.additionalContext)))
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  on('classic.UserPromptSubmit', async ($, e, next) => {
    const result = await next(e)
    try {
      await update($, records, list => addHookOutputs(openRecord(list), hookOutputs('UserPromptSubmit', result.additionalContext)))
      await update($, viewing, () => null)
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  // Each message the engine injects (reminders, listings, hook context, mentioned files), measured as the model receives it
  on('prompt.attachment', async ($, e, next) => {
    const result = await next(e)
    try {
      const origin = e.origin.kind === 'engine' ? 'engine' : `${e.origin.kind} ${e.origin.event}`
      const sent = result.text ?? ''
      await update($, records, list => addItems(list, [{
        kind: 'injected', name: e.type, origin, chars: sent.length, isDropped: result.text === null,
      }]))
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    try {
      const system: SystemPrompt = systemPrompt(e, result.sections)
      const previous = await read($, lastSystem)
      await update($, records, list => setSystem(list, system, previous))
      await update($, lastSystem, () => system)
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  // The CLAUDE.md block: fires once per conversation (again after /clear or a compaction)
  on('prompt.context', async ($, e, next) => {
    const result = await next(e)
    try {
      const listed = result.instructionFiles ?? e.instructionFiles ?? []
      const found = listed.map(file => ({ path: file.path, kind: file.kind, reason: 'session start', parent: file.parent, chars: file.content.length }))
      await update($, files, known => mergeFiles(known, found))
      await update($, records, list => addItems(list, result.blocks.map(block => ({ kind: 'context block', name: block.name, origin: 'engine', chars: block.text.length }))))
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  on('classic.InstructionsLoaded', async ($, e, next) => {
    const result = await next(e)
    try {
      const text = await $.fs.read(e.file_path).catch(() => undefined)
      const chars = typeof text === 'string' ? text.length : undefined
      const reason = e.load_reason.replace(/_/g, ' ')
      await update($, files, known => mergeFiles(known, [{ path: e.file_path, kind: e.memory_type.toLowerCase(), reason, parent: e.parent_file_path, chars }]))
      if (e.load_reason !== 'session_start') {
        await update($, records, list => addItems(list, [{ kind: 'instruction file', name: e.file_path, origin: reason, chars: chars ?? 0 }]))
      }
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  on('tool.call', { tool: 'Skill' }, async ($, e, next) => {
    const result = await next(e)
    try {
      await update($, records, list => addItems(list, [{ kind: 'skill', name: e.skill, origin: 'Skill tool result', chars: result.text?.length ?? 0 }]))
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  // The free local estimate; the full per-item count is the pane's button
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    try {
      const { context } = await $.session.usage()
      await update($, records, list => setUsage(list, { tokens: context.tokens ?? null, window: context.window, percent: context.percent ?? null }))
    } catch {
      // Diagnostics must never interrupt or change the underlying hook result.
    }

    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const list = await read($, records)
    const latest = list.at(-1)
    if (e.props.hasSurvey || !latest || !(await read($, isOn))) return next(e)
    const { Text } = $.ui.resolve(e)

    return <Text dimColor wrap="truncate-end">{bandLine(latest, checks(list, latest.index))}</Text>
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const homeDir = await home($)
    const list = await read($, records)
    const tokens: Breakdown | null = await read($, breakdown)
    const wanted = await read($, viewing)
    const record = list.find(r => r.index === wanted) ?? list.at(-1)
    const lastSeen = list.at(-1)?.index ?? 0
    const step = (delta: number) => update($, viewing, () => Math.max(list[0]?.index ?? 0, Math.min(lastSeen, (record?.index ?? 0) + delta)))
    const lines = (strings: string[]) => strings.map((line, position) => <Text key={String(position)}>{line}</Text>)
    const heading = (text: string) => [<Text key={`${text}-gap`}> </Text>, <Text key={text} bold>{text}</Text>]

    const header = (
      <Box columnGap={2} flexWrap="wrap">
        <Text bold>{record ? `${TITLE} · ${record.index === 0 ? 'session start' : `prompt #${record.index}`} of ${lastSeen}` : TITLE}</Text>
        <Button key="prev" plain hotkey="p" onPress={() => step(-1)}><Text>Prev</Text></Button>
        <Button key="next" plain hotkey="n" onPress={() => step(1)}><Text>Next</Text></Button>
        <Button key="tokens" plain hotkey="t" onPress={() => countTokens($)}><Text>Count tokens</Text></Button>
        <Button key="off" plain hotkey="o" onPress={() => setOn($, false)}><Text>Turn off</Text></Button>
      </Box>
    )
    if (!record) return <Box flexDirection="column">{header}<Text dimColor>Nothing seen yet: send a prompt.</Text></Box>

    const found = checks(list, record.index)
    const loaded = [...record.items].sort((a, b) => b.chars - a.chars)
    const system = record.system
    const systemSince = [...list].reverse().find(r => r.index <= record.index && r.system)
    const fileTree = drawTree((await read($, files)).map(file => ({ parts: displayParts(file.path, homeDir), label: fileLabel(file) })))
    const usage = record.usage

    return (
      <Box flexDirection="column">
        {header}
        {heading('Checks')}
        {found.map(check => <Text key={check.text} wrap="wrap" color={check.isOk === false ? 'red' : undefined}>{`${MARK[`${check.isOk}`]} ${check.text}`}</Text>)}
        {heading(`Loaded with this prompt: ${loaded.length} items, ${count(charsOf(loaded))} chars`)}
        {loaded.length === 0 ? <Text dimColor>Nothing injected beyond the conversation itself.</Text> : lines(loaded.map(itemLine))}
        {record.hookOutputs.length > 0 && heading('Hook output as returned (before Claude Code caps it)')}
        {lines(record.hookOutputs.map(o => `${count(o.chars).padStart(8)}  ${o.event}: [text omitted]`))}
        {heading(system
          ? `System prompt changed here: ${system.sections.length} sections, ${count(system.sections.reduce((s, x) => s + x.chars, 0))} chars, style ${system.outputStyle}, ${system.tools} tools`
          : systemSince ? `System prompt unchanged since #${systemSince.index}` : 'System prompt: not observed yet')}
        {system && lines([...system.sections].sort((a, b) => b.chars - a.chars).map(s => `${count(s.chars).padStart(8)}  ${s.id} (${s.scope})`))}
        {heading('Instruction files Claude Code loaded')}
        {fileTree.length === 0 ? <Text dimColor>None reported yet.</Text> : lines(fileTree)}
        {heading('Boot rules: observed through SessionStart hook output; no disk preflight available')}
        {heading('Tokens')}
        <Text dimColor>{usage?.tokens ? `After this prompt: ~${count(usage.tokens)} of ${count(usage.window)} (${usage.percent ?? '?'}%), local estimate` : 'No estimate yet (taken when the turn completes).'}</Text>
        {tokens && <Text dimColor>{`Full count at #${tokens.index}: ${count(tokens.total)} of ${count(tokens.max)} tokens`}</Text>}
        {tokens && lines([...tokens.categories, ...tokens.items].map(row => `${count(row.tokens).padStart(8)}  ${row.group}: ${row.name.replace(homeDir, '~')}`))}
      </Box>
    )
  })
}
