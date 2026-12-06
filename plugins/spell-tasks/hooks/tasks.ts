import type { Row, TaskScope } from '../types'

const TASK = /^(\s*)[-*] \[( |x|X)\] (.*)$/
const HEADING = /^#{1,6} (.*)$/

// Global lists default to the harness state folder: $AI_HOME, else ~/.spellbook (bin/tasks applies the same rule)
export function defaultListsFolder(aiHome: string | undefined): string {
  return `${(aiHome ?? '').replace(/\/+$/, '') || '~/.spellbook'}/state/tasks`
}

// A line of its own in the list file; invisible when the markdown renders
export const PINNED_MARKER = '<!-- pinned -->'

// Lines after the closing `---` of a leading frontmatter block (Obsidian properties) are content; the block itself is not shown
function bodyStart(lines: string[]): number {
  if (lines[0] !== '---') return 0
  const end = lines.indexOf('---', 1)

  return end === -1 ? 0 : end + 1
}

// Tasks and headings are what the pane acts on; any other text line (prose, tables, plain bullets) is a note it only displays
export function parse(text: string): Row[] {
  const rows: Row[] = []
  const lines = text.split('\n')
  lines.forEach((raw, line) => {
    if (line < bodyStart(lines)) return
    const task = TASK.exec(raw)
    if (task) {
      rows.push({ kind: 'task', line, indent: Math.floor((task[1] ?? '').length / 2), isDone: task[2] !== ' ', text: task[3] ?? '' })
      return
    }
    const heading = HEADING.exec(raw)
    if (heading) rows.push({ kind: 'heading', line, text: heading[1] ?? '' })
    else if (raw.trim() !== '' && raw.trim() !== PINNED_MARKER) rows.push({ kind: 'note', line, text: raw.trimEnd() })
  })

  return rows
}

// Flips one checkbox; returns undefined when the line no longer holds the task the pane showed (file changed meanwhile)
export function toggle(text: string, line: number, expected: string): string | undefined {
  const lines = text.split('\n')
  const match = TASK.exec(lines[line] ?? '')
  if (!match || match[3] !== expected) return undefined
  lines[line] = (lines[line] ?? '').replace(/\[( |x|X)\]/, match[2] === ' ' ? '[x]' : '[ ]')

  return lines.join('\n')
}

// The list whose name matches the git branch (or a prefix of it, e.g. a ticket key) wins; else the newest file
export function pick(lists: { name: string; mtimeMs: number }[], branch: string): string | null {
  const exact = lists.find(l => l.name === branch)
  if (exact) return exact.name
  const prefix = lists.find(l => branch !== '' && branch.startsWith(l.name))
  if (prefix) return prefix.name
  const newest = [...lists].sort((a, b) => b.mtimeMs - a.mtimeMs)[0]

  return newest?.name ?? null
}

export function isPinned(text: string): boolean {
  return text.split('\n').some(line => line.trim() === PINNED_MARKER)
}

// The caller's order decides between several pinned lists (project scope first, then global, each by name)
export function firstPinned(entries: { key: string; text: string }[]): string | null {
  return entries.find(e => isPinned(e.text))?.key ?? null
}

// One line item: surrounding space trimmed, line breaks folded so the text stays a single task line
export function cleanItem(raw: string): string {
  return raw.replace(/\s*[\r\n]+\s*/g, ' ').trim()
}

// The bundled CLI's rule for list names (they become file names)
export function isListName(name: string): boolean {
  return /^[\w.-]+$/.test(name)
}

// Appends at the very end of the file, as `tasks add` does
export function addTask(text: string, item: string): string {
  const body = text.replace(/\n+$/, '')

  return `${body === '' ? '' : `${body}\n`}- [ ] ${item}\n`
}

// A task and the task lines right after it with longer leading whitespace; a blank or note line ends it
function subtreeEnd(lines: string[], line: number): number {
  const own = (TASK.exec(lines[line] ?? '')?.[1] ?? '').length
  let end = line + 1
  while (end < lines.length) {
    const match = TASK.exec(lines[end] ?? '')
    if (!match || (match[1] ?? '').length <= own) break
    end++
  }

  return end
}

const holds = (lines: string[], line: number, expected: string) => TASK.exec(lines[line] ?? '')?.[3] === expected

// Removes the task with its nested subtasks; undefined when the line no longer holds the task the pane showed
export function removeTask(text: string, line: number, expected: string): string | undefined {
  const lines = text.split('\n')
  if (!holds(lines, line, expected)) return undefined
  lines.splice(line, subtreeEnd(lines, line) - line)

  return lines.join('\n')
}

// Replaces the text after the checkbox, keeping indent and state
export function editTask(text: string, line: number, expected: string, item: string): string | undefined {
  const lines = text.split('\n')
  const match = TASK.exec(lines[line] ?? '')
  if (!match || match[3] !== expected || item === '') return undefined
  lines[line] = `${match[1] ?? ''}- [${match[2]}] ${item}`

  return lines.join('\n')
}

export function clearDone(text: string): { text: string; removed: number } {
  const lines = text.split('\n')
  const kept: string[] = []
  let removed = 0
  for (let i = 0; i < lines.length; ) {
    const match = TASK.exec(lines[i] ?? '')
    if (match && match[2] !== ' ') {
      const end = subtreeEnd(lines, i)
      removed += end - i
      i = end
    } else {
      kept.push(lines[i] ?? '')
      i++
    }
  }

  return { text: kept.join('\n'), removed }
}

// Undo writes back only while the file is still what the delete left (null: the file is gone)
export function canUndo(current: string | null, after: string | null): boolean {
  return current === after
}

// Three places a list can live; the key prefix keeps equal names in different places apart (`p:` and `g:` predate `o:`)
const PREFIX: Record<TaskScope, string> = { local: 'p', global: 'g', personal: 'o' }

export const keyFor = (scope: TaskScope, name: string): string => `${PREFIX[scope]}:${name}`

export function scopeOfKey(key: string): TaskScope {
  return key.startsWith('p:') ? 'local' : key.startsWith('o:') ? 'personal' : 'global'
}

export const SCOPE_LABEL: Record<TaskScope, string> = { local: 'local', global: 'global', personal: 'personal' }

// The vaults Obsidian's registry file lists: `vaults` is an object keyed by vault id (an array is read too); anything malformed gives none
export function registryVaults(text: string): { path: string; isOpen: boolean }[] {
  try {
    const parsed = JSON.parse(text) as { vaults?: unknown }
    const entries = Array.isArray(parsed.vaults) ? parsed.vaults : Object.values((parsed.vaults ?? {}) as object)

    return entries.flatMap(v => {
      const entry = v as { path?: unknown; open?: unknown }

      return typeof entry.path === 'string' && entry.path !== '' ? [{ path: entry.path.replace(/\/+$/, ''), isOpen: entry.open === true }] : []
    })
  } catch {
    return []
  }
}

// Exactly one open vault, else exactly one vault; several candidates are ambiguous, so none is chosen
export function pickVault(vaults: { path: string; isOpen: boolean }[]): string | null {
  const open = vaults.filter(v => v.isOpen)
  const pool = open.length > 0 ? open : vaults

  return pool.length === 1 ? (pool[0]?.path ?? null) : null
}

// A folder inside the vault: relative, no `..`, no empty or dot-only parts
export function vaultSubfolder(raw: string | undefined): string | null {
  const value = (raw ?? '').trim().replace(/^\/+|\/+$/g, '')
  if (value === '') return 'Tasks'
  if ((raw ?? '').trim().startsWith('/') || /^[A-Za-z]:/.test(value)) return null
  const parts = value.split(/[\\/]+/)

  return parts.some(p => p === '' || p === '.' || p === '..') ? null : parts.join('/')
}

// Obsidian properties for a list stored in the vault; a list that has them already is left as it is
export function withFrontmatter(text: string, created: string): string {
  if (text.startsWith('---\n')) return text

  return `---\ntags: [reference]\ncreated: ${created}\n---\n\n${text}`
}

const ADDED_FRONTMATTER = /^---\ntags: \[reference\]\ncreated: \d{4}-\d{2}-\d{2}\n---\n\n/

// Removes only the properties withFrontmatter added, for a list leaving the vault; other front matter stays
export function withoutFrontmatter(text: string): string {
  return text.replace(ADDED_FRONTMATTER, '')
}
