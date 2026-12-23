import { describe, expect, it } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { copiedFrom } from '../src/city/copies.ts'
import { placeProps } from '../src/city/props.ts'
import { venueMatch } from '../src/city/venues.ts'
import { extractImports, importLanguageOf } from '../src/imports/extract.ts'
import { findImports } from '../src/imports/importData.ts'
import { readPackageJson } from '../src/imports/manifests.ts'
import { countTodos } from '../src/imports/todos.ts'
import type { FileEntry, RepoData } from '../src/types.ts'

/**
 * Anyone can send a link that opens a repo of their own in the app. So names
 * and texts made to break it must not crash the page or hold it up.
 */

const SIZE = 400_000 // the biggest file that the app reads
/** How much longer everything may take on the machine that runs the checks on GitHub. */
const PATIENCE = import.meta.env.SLOW_MACHINE ? 4 : 1
const fill = (piece: string) => piece.repeat(Math.ceil(SIZE / piece.length)).slice(0, SIZE)
const timed = (work: () => unknown): number => {
  const start = performance.now()
  work()
  return performance.now() - start
}

describe('texts made to freeze the page', () => {
  const texts: [path: string, what: string, text: string][] = [
    ['a.js', 'imports without an end', fill('import ')],
    ['a.js', 'imports with open comments', fill('import /* ')],
    ['a.js', 'imports with open brackets', fill('import { a, ')],
    ['a.js', 'spaces after an import', `import${fill(' ')}`],
    ['a.js', 'spaces after a from', `import x from${fill(' ')}`],
    ['a.js', 'escaped quotes', `// TODO\n${fill('\\"')}`],
    ['a.js', 'apostrophes', `// TODO\n${fill("' ")}`],
    ['a.js', 'comments without an end', `// TODO\n${fill('/* ')}`],
    ['a.js', 'web comments without an end', `// TODO\n${fill('<!-- ')}`],
    ['a.py', 'dots', `from ${fill('.')}`],
    ['a.py', 'open brackets', fill('(')],
    ['a.py', 'spaces in brackets', `(${fill(' ')})`],
    ['a.py', 'spaces in a list of names', `from a import b${fill(' ')}c`],
    ['a.py', 'texts without an end', `# TODO\n${fill('""" \'\'\' ')}`],
    ['a.go', 'empty lines', fill('\n')],
    ['a.go', 'import lists without an end', fill('import (\n')],
    ['a.go', 'imports without a name', fill('import a ')],
    ['a.css', 'imports without a name', fill('@import url( ')],
  ]
  it.each(texts)('%s: %s', (path, _, text) => {
    // One walk through the text takes a few milliseconds. The slow way took from seconds to minutes.
    expect(timed(() => extractImports(path, text))).toBeLessThan(1000 * PATIENCE)
    expect(timed(() => countTodos(path, text))).toBeLessThan(1000 * PATIENCE)
  })

  // Following an import takes work too, and here every import is a different one.
  const many = (count: number, each: (index: number) => string) => Array.from({ length: count }, (_, index) => each(index)).join('\n')
  const deep = (folders: number) => 'f/'.repeat(folders)
  const repos: [what: string, repo: Record<string, string>][] = [
    [
      'a package that names thousands of files, none of them there',
      { 'package.json': JSON.stringify({ name: 'p', exports: Array.from({ length: 4000 }, (_, index) => `./${index}`) }), 'a.js': many(4000, (index) => `import"p?${index}"`) },
    ],
    [
      'a package with thousands of patterns',
      {
        'package.json': JSON.stringify({ name: 'p', exports: Object.fromEntries(Array.from({ length: 8000 }, (_, index) => [`./${index}/*`, './x.js'])) }),
        'a.js': many(8000, (index) => `import"p/none${index}"`),
      },
    ],
    ['imports from the source folder, in a file hundreds of folders deep', { [`${deep(400)}a.js`]: many(2000, (index) => `import"@/x${index}"`) }],
    ['Python imports in a file hundreds of folders deep', { [`${deep(400)}a.py`]: many(2000, (index) => `import x${index}`) }],
  ]
  it.each(repos)('%s', (_, repo) => {
    const files = Object.entries(repo).map(([path, text]): FileEntry => [path, text.length])
    // Without a limit on how far to look, each of these takes from seconds to minutes.
    expect(timed(() => findImports(files, new Map(Object.values(repo).entries())))).toBeLessThan(2000 * PATIENCE)
  })

  it('a file name with a long number', () => {
    expect(timed(() => copiedFrom(`final${'1'.repeat(200)}x.txt`, new Set()))).toBeLessThan(50 * PATIENCE)
    expect(copiedFrom('final_v2.js', new Set())).toBe('')
    expect(copiedFrom('report-final-2.docx', new Set())).toBe('report.docx')
    expect(copiedFrom('slides_final_final.key', new Set())).toBe('slides.key')
  })

  it('a package.json that goes thousands of levels deep', () => {
    const deep = `{"name":"x","exports":${'{"import":'.repeat(4000)}"./a.js"${'}'.repeat(4000)}}`
    expect(readPackageJson('', deep)?.name).toBe('x')
    expect(readPackageJson('', '{"name":"x","exports":{"import":{"default":"./a.js"}}}')?.entry).toEqual(['./a.js'])
  })
})

describe('names that JavaScript already has an answer for', () => {
  const names = ['constructor', 'constructor.md', 'Constructor', '__proto__.md', 'toString.txt', 'valueOf', 'hasOwnProperty.js', 'notes.constructor', 'a.toString']

  it('are ordinary file names', () => {
    for (const name of names) expect(venueMatch(name)).toBeNull()
    expect(importLanguageOf('notes.constructor')).toBeNull()
  })

  it('make a city like any other', () => {
    const files: FileEntry[] = [...names, ...names.map((name) => `constructor/${name}`), ...names.map((name) => `services/__proto__/${name}`)].map((path) => [path, 900])
    const repo: RepoData = { owner: 'a', repo: 'constructor', branch: 'main', description: '', stars: 0, fetchedAt: 0, files }
    const { layout } = buildCity(repo)
    expect(layout.buildings).toHaveLength(files.length)
    expect(() => placeProps(layout)).not.toThrow()
    expect(() => findImports(files, new Map(files.map((_, index) => [index, 'import "a"'])))).not.toThrow()
  })
})
