// Finds the background color of the iTerm2 session this Claude Code runs in, so a pane can blend with the terminal.
// The engine exposes no terminal colors and the pane would otherwise sit on its own grey. Anything but iTerm2 returns undefined
// and the caller leaves the pane unpainted. The same file is copied into each mod, as mods cannot share code.

export type Run = (argv: string[]) => Promise<{ exitCode: number; stdout: string }>

const SESSION = /^[^:\s]+:([0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12})$/

// The id is spliced into AppleScript, so only a well-formed UUID gets through
export const sessionUuid = (env: string | undefined) => (env ? SESSION.exec(env)?.[1] : undefined)

// "7866, 4844, 11496" (16 bits per channel, optionally with alpha) to 0..1
export function parseColor(stdout: string): [number, number, number] | null {
  const parts = stdout.trim().split(/\s*,\s*/).map(Number)
  if (parts.length < 3 || parts.slice(0, 3).some(n => !Number.isFinite(n) || n < 0 || n > 65535)) return null

  return [parts[0]! / 65535, parts[1]! / 65535, parts[2]! / 65535]
}

const decode = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const encode = (c: number) => {
  const v = Math.min(Math.max(c, 0), 1)

  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
}
const P3_TO_XYZ = [[0.4865709, 0.2656677, 0.1982173], [0.2289746, 0.6917385, 0.0792869], [0, 0.0451134, 1.0439444]]
const XYZ_TO_SRGB = [[3.2404542, -1.5371385, -0.4985314], [-0.969266, 1.8760108, 0.041556], [0.0556434, -0.2040259, 1.0572252]]
const mul = (m: number[][], v: number[]) => m.map(row => row[0]! * v[0]! + row[1]! * v[1]! + row[2]! * v[2]!)

// iTerm profiles are in Display P3; truecolor escape codes are sRGB
export function toHex(p3: [number, number, number]): string {
  const channels = mul(XYZ_TO_SRGB, mul(P3_TO_XYZ, p3.map(decode))).map(encode)

  return `#${channels.map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`
}

// Moves a #rrggbb color `amount` (0..1) of the way toward white, for a selection highlight that follows the theme
export function lighten(hex: string, amount: number): string {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

  return `#${channels.map(c => Math.round(c + (255 - c) * amount).toString(16).padStart(2, '0')).join('')}`
}

export async function terminalBackground(sessionEnv: string | undefined, run: Run): Promise<string | undefined> {
  const uuid = sessionUuid(sessionEnv)
  if (!uuid) return undefined
  const script = `tell application "iTerm2"
  repeat with w in windows
    repeat with t in tabs of w
      repeat with s in sessions of t
        if unique id of s is "${uuid}" then return background color of s
      end repeat
    end repeat
  end repeat
  return "not found"
end tell`
  try {
    const { exitCode, stdout } = await run(['osascript', '-e', script])
    const color = exitCode === 0 ? parseColor(stdout) : null

    return color ? toHex(color) : undefined
  } catch {
    return undefined
  }
}
