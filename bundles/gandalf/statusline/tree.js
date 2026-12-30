// The desktop app has no status line under the prompt, so there the same rows are drawn above it.
// It takes elements, not color codes, so each colored run of a row becomes a Text.
const LEVELS = [0, 95, 135, 175, 215, 255]

// Terminal color 16 to 255 as the hex color it stands for; 232 up are grays.
// 0 to 15 have no fixed color, because each terminal sets its own.
export function hex(code) {
  if (code < 16) throw new RangeError(`Theme color ${code} has no fixed value; use 16 to 255`)
  if (code >= 232) return '#' + (8 + (code - 232) * 10).toString(16).padStart(2, '0').repeat(3)
  const index = code - 16
  return '#' + [Math.floor(index / 36), Math.floor(index / 6) % 6, index % 6]
    .map(level => LEVELS[level].toString(16).padStart(2, '0')).join('')
}

export function runs(row) {
  const found = []
  let style = {}
  // The split keeps the codes: odd entries are codes, even ones the text between them
  row.split(/\u001b\[([0-9;]*)m/).forEach((part, index) => {
    if (index % 2 === 0) {
      if (part) found.push({ ...style, text: part })
      return
    }
    const color = part.match(/38;5;(\d+)$/)
    style = color ? { color: hex(Number(color[1])), ...(part.startsWith('1;') && { weight: 'bold' }) } : {}
  })
  return found
}

// No background, and text without a theme color takes the app's own, so it stays readable in light and dark mode
export function tree({ Box, Text }, text) {
  return Box({
    flexDirection: 'column',
    paddingX: 1,
    children: text.split('\n').map(row => Text({
      mono: true,
      wrap: 'clip',
      children: runs(row).map(({ text: part, ...style }) => Text({ ...style, children: [part] })),
    })),
  })
}
