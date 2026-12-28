export type Row =
  | { kind: 'task'; line: number; indent: number; isDone: boolean; text: string }
  | { kind: 'heading'; line: number; text: string }
  | { kind: 'note'; line: number; text: string }

// Where a list lives: the session folder's .tasks, the global lists folder, or the Obsidian vault
export type TaskScope = 'local' | 'global' | 'personal'

// What the pane's text field or button row does next. `ask-personal` and `ask-place` are the two questions a new list answers
// before its name is typed; `move` picks the scope the current list goes to
export type Mode =
  | { kind: 'add' }
  | { kind: 'edit'; line: number; text: string; number: number }
  | { kind: 'ask-personal' }
  | { kind: 'ask-place' }
  | { kind: 'new-list'; scope: TaskScope }
  | { kind: 'move' }

// The file text before and after the last delete; `after` null: the delete removed the file
export type Undo = { path: string; key: string; before: string; after: string | null; label: string }

declare module 'claude-code' {
  interface PluginState {
    'spell-tasks': {
      lists: string[]
      current: string | null
      rows: Row[]
      error: string | null
      mode: Mode
      confirming: string | null
      hideDone: boolean
      undo: Undo | null
      inputId: number
      personal: string | null
    }
  }
}
