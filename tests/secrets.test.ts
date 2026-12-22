import { describe, expect, it } from 'vitest'
import { KONAMI, konamiProgress, secretReply } from '../src/secrets.ts'

describe('konamiProgress', () => {
  const type = (codes: string[]) => codes.reduce(konamiProgress, 0)

  it('completes on the full code', () => {
    expect(type(KONAMI)).toBe(KONAMI.length)
  })

  it('starts over on a wrong key', () => {
    expect(type([...KONAMI.slice(0, 5), 'KeyX'])).toBe(0)
    expect(type(['KeyW', 'KeyA', 'KeyS'])).toBe(0)
  })

  it('forgives extra ups at the start', () => {
    expect(type(['ArrowUp', 'ArrowUp', 'ArrowUp', ...KONAMI.slice(2)])).toBe(KONAMI.length)
  })

  it('lets a failed attempt run straight into a new one', () => {
    expect(type([...KONAMI.slice(0, 6), ...KONAMI])).toBe(KONAMI.length)
  })
})

describe('secretReply', () => {
  it.each(['42', 'sudo', 'sudo make me a sandwich', 'rm -rf /', 'xyzzy', ':q', 'vim', 'git blame', 'konami', 'easter eggs', '418'])('answers "%s"', (query) => {
    expect(secretReply(query)?.text).toMatch(/\.$/)
  })

  it('ignores case and stray spaces', () => {
    expect(secretReply('  Hello,   World! ')).toEqual(secretReply('hello world'))
    expect(secretReply('GIT BLAME')).not.toBeNull()
  })

  it('sets off fireworks for a few of them', () => {
    expect(secretReply('hello world')?.effect).toBe('fireworks')
    expect(secretReply('party')?.effect).toBe('fireworks')
    expect(secretReply('42')?.effect).toBeUndefined()
  })

  it('makes it Friday, and Monday again', () => {
    expect(secretReply('Friday')?.effect).toBe('friday')
    expect(secretReply('monday')?.effect).toBe('monday')
    expect(secretReply('friday.ts')).toBeNull()
  })

  it('leaves ordinary searches alone', () => {
    expect(secretReply('')).toBeNull()
    expect(secretReply('index.ts')).toBeNull()
    expect(secretReply('420')).toBeNull()
    expect(secretReply('sudoku')).toBeNull()
    expect(secretReply('party.ts')).toBeNull()
  })
})
