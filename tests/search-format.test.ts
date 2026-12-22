import { describe, expect, it } from 'vitest'
import { formatBytes, formatCompact, formatShare, ordinal, plural, timeAgo } from '../src/format.ts'
import { createFileSearch } from '../src/search.ts'

const files = [
  'src/plugins/cssPlugin.ts',
  'src/plugin.ts',
  'docs/plugin.ts.md',
  'playground/deep/nested/plugin.ts',
  'src/config.ts',
].map((path) => ({ path, name: path.split('/').pop()! }))

describe('file search', () => {
  const search = createFileSearch(files)
  const paths = (query: string) => search(query).map((index) => files[index].path)

  it('ranks exact names first, shortest path first, then partial matches', () => {
    expect(paths('plugin.ts')).toEqual([
      'src/plugin.ts', // exact name, short path
      'playground/deep/nested/plugin.ts', // exact name, longer path
      'docs/plugin.ts.md', // name starts with the query
      'src/plugins/cssPlugin.ts', // name only contains it
    ])
  })

  it('ignores letter case and needs every word to match', () => {
    expect(paths('CSSPLUGIN')).toEqual(['src/plugins/cssPlugin.ts'])
    expect(paths('plugin playground')).toEqual(['playground/deep/nested/plugin.ts'])
    expect(paths('plugin nothing')).toEqual([])
  })

  it('returns nothing for an empty query and respects the limit', () => {
    expect(paths('   ')).toEqual([])
    expect(search('ts', 2)).toHaveLength(2)
  })
})

describe('formatting', () => {
  it('formats sizes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(950)).toBe('950 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
    expect(formatBytes(250 * 1024)).toBe('250 KB')
  })

  it('formats counts, ranks and shares', () => {
    expect(plural(1, 'file')).toBe('1 file')
    expect(plural(12345, 'file')).toBe('12,345 files')
    expect(plural(0, 'file')).toBe('0 files')
    expect(plural(2, 'library')).toBe('2 libraries')
    expect(plural(2, 'highway')).toBe('2 highways')
    expect(plural(2, 'control box')).toBe('2 control boxes')
    expect(formatCompact(85_300)).toBe('85k')
    expect(formatCompact(1500)).toBe('1.5k')
    expect([1, 2, 3, 4, 11, 12, 13, 21, 102].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '102nd'])
    expect(formatShare(0.085)).toBe('8.5%')
    expect(formatShare(0.0004)).toBe('<0.1%')
  })

  it('describes how long ago something happened', () => {
    const now = 1_000_000_000
    expect(timeAgo(now - 20_000, now)).toBe('less than 1 minute ago')
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 minutes ago')
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 hours ago')
    expect(timeAgo(now - 49 * 3_600_000, now)).toBe('2 days ago')
  })
})
