import { expect, test } from 'claude-code/testing'

import { displayParts, drawTree, fileLabel, mergeFiles } from './tree'

test('drawTree nests folders and labels files', () => {
  const lines = drawTree([
    { parts: ['session-core.md'], label: '3 chars' },
    { parts: ['local', 'work', 'session-work.md'], label: '2 chars' },
  ])
  expect(lines).toEqual(['├── session-core.md  (3 chars)', '└── local/', '    └── work/', '        └── session-work.md  (2 chars)'])
})

test('displayParts shortens the home folder and leaves other paths whole', () => {
  expect(displayParts('/h/ai/CLAUDE.md', '/h')).toEqual(['~', 'ai', 'CLAUDE.md'])
  expect(displayParts('/home2/CLAUDE.md', '/h')).toEqual(['/', 'home2', 'CLAUDE.md'])
})


test('mergeFiles keeps the first report of a path', () => {
  const first = { path: '/p/CLAUDE.md', kind: 'project', reason: 'session start', chars: 5 }
  const merged = mergeFiles([first], [{ path: '/p/CLAUDE.md', kind: 'project', reason: 'compact' }, { path: '/p/a/CLAUDE.md', kind: 'project', reason: 'nested traversal' }])
  expect(merged.map(file => file.reason)).toEqual(['session start', 'nested traversal'])
  expect(fileLabel({ path: '/p/AGENTS.md', kind: 'project', reason: 'session start', parent: '/p/CLAUDE.md', chars: 1441 })).toBe('1,441 chars, project, @import from CLAUDE.md')
})
