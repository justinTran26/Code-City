/**
 * Finds what a source file imports, by reading its text.
 *
 * This is pattern matching, not a real parser: it looks for the lines that
 * say "import", "require", "from x import y" and so on. That is enough to see
 * which files use which, and it runs in the browser with no build step. It can
 * be fooled by an import written inside a comment or a string, and it does not
 * see calls between files that involve no import (two Go files in one package,
 * say).
 *
 * Only the languages below are read. A file in any other language has no
 * known imports, which is not the same as importing nothing.
 *
 * The files are other people's, up to 400 KB each. So nothing here may take
 * longer than one walk through the text, whatever is in it: no pattern looks
 * at the same stretch again and again. tests/hostile.test.ts keeps watch.
 */

export type ImportLanguage = 'js' | 'python' | 'go' | 'css'

// A Map and not an object: an object also has an answer for "constructor".
const BY_EXTENSION = new Map<string, ImportLanguage>(Object.entries({
  js: 'js',
  jsx: 'js',
  mjs: 'js',
  cjs: 'js',
  ts: 'js',
  tsx: 'js',
  mts: 'js',
  cts: 'js',
  vue: 'js',
  svelte: 'js',
  astro: 'js',
  py: 'python',
  pyi: 'python',
  go: 'go',
  css: 'css',
  scss: 'css',
  sass: 'css',
  less: 'css',
}))

/** The language a file's imports are read as, or null when its language is not one we read. */
export function importLanguageOf(path: string): ImportLanguage | null {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  if (name.endsWith('.min.js') || name.endsWith('.min.css')) return null
  const dot = name.lastIndexOf('.')
  return dot <= 0 ? null : (BY_EXTENSION.get(name.slice(dot + 1)) ?? null)
}

const JS_PATTERNS = [
  // import 'y'
  /\bimport\s*['"]([^'"\n]+)['"]/g,
  // require('y') and import('y'), also with a note to the bundler: import(/* webpackChunkName: "y" */ './y')
  /\b(?:require|import)\s*\(\s*(?:\/\*[^*]*\*\/\s*)*['"]([^'"\n]+)['"]\s*\)/g,
]

const CSS_PATTERNS = [
  // @use 'y', @import url('y'), and in Less @import (reference) 'y'
  /@(?:import|use|forward)\s+(?:\([^()\n]*\)\s*)?(?:url\(\s*)?['"]([^'"\n]+)['"]/g,
  /@import\s+url\(\s*([^'")\s]+)\s*\)/g,
]
/** Sass can import a list: @import 'x', 'y'. This is each name after the first one. */
const CSS_LIST = /\s*,\s*['"]([^'"\n]+)['"]/y

function matches(text: string, patterns: RegExp[]): string[] {
  const found: string[] = []
  for (const pattern of patterns) for (const match of text.matchAll(pattern)) found.push(match[1])
  return found
}

function cssImports(text: string): string[] {
  const found = matches(text, CSS_PATTERNS)
  for (const first of text.matchAll(/@import\s+['"][^'"\n]+['"]/g)) {
    CSS_LIST.lastIndex = first.index + first[0].length
    for (let next = CSS_LIST.exec(text); next; next = CSS_LIST.exec(text)) found.push(next[1])
  }
  return found
}

/**
 * import x from 'y', import { a } from 'y', export * from 'y'. The 'from' may
 * be lines below the 'import', with comments in between.
 */
function jsImports(text: string): string[] {
  const found: string[] = []
  const start = /\b(?:import|export)\b/g
  // What can follow: the file's name, a comment, or something that says this was not that kind of import after all.
  // The end of a pattern such as "packages/*" does not open a comment.
  const next = /\bfrom\s*['"]([^'"\n]+)['"]|\/\/[^\n]*|(?<![\w*.])\/\*|['"`;()]/g
  while (start.test(text)) {
    next.lastIndex = start.lastIndex
    for (let token = next.exec(text); token; token = next.exec(text)) {
      if (token[1] !== undefined) found.push(token[1])
      if (token[0] === '/*') {
        const end = text.indexOf('*/', next.lastIndex)
        if (end === -1) return found
        next.lastIndex = end + 2
      } else if (!token[0].startsWith('//')) break
    }
    if (next.lastIndex === 0) break // it came to the end of the text
    start.lastIndex = next.lastIndex
  }
  return found
}

/**
 * Python imports. "from a.b import c" may mean the module a/b/c.py or just a
 * name defined in a/b.py, and only the file list can say which. So it is
 * written "a.b|c": resolve.ts tries a.b.c first, then falls back to a.b.
 *
 * "import a.b"            -> a.b
 * "from a.b import c, d"  -> a.b|c, a.b|d
 * "from . import x"       -> .|x
 * "from ..core import *"  -> ..core
 */
function pythonImports(text: string): string[] {
  const found: string[] = []
  // Comments go first: one can stand between the names, or hold a bracket. Then "from x import (\n a,\n b\n)" goes onto one line.
  const joined = text
    .replace(/#[^\n]*/g, '')
    .replace(/\\\n/g, ' ')
    .replace(/\(([^()]*)\)/g, (_, inside: string) => inside.replaceAll('\n', ' '))
  for (const line of joined.split(/[\n;]/)) {
    const from = /^\s*from\s+([\w.]+)\s+import\s+(.+)$/.exec(line)
    if (from) {
      const base = from[1]
      const names = from[2].split(',').flatMap((name) => /^\s*(\w+)(?:\s+as\s+\w+)?\s*$/.exec(name)?.[1] ?? [])
      if (names.length === 0) found.push(base)
      for (const name of names) found.push(`${base}|${name}`)
      continue
    }
    const plain = /^\s*import\s+(.+)$/.exec(line)
    if (plain) for (const each of plain[1].split(',')) found.push(...(/^\s*([\w.]+)(?:\s+as\s+\w+)?\s*$/.exec(each)?.slice(1) ?? []))
  }
  return found
}

/** Go imports: `import "a/b"` and the paths inside `import ( ... )`. */
function goImports(text: string): string[] {
  const found: string[] = []
  const block = /^[ \t]*import\s*\(/gm
  while (block.test(text)) {
    // Line by line up to the bracket that closes it. A comment can hold a bracket too.
    for (let at = block.lastIndex; at < text.length; ) {
      const lineEnd = text.indexOf('\n', at)
      const end = lineEnd === -1 ? text.length : lineEnd
      const [line] = text.slice(at, end).split('//')
      for (const match of line.matchAll(/"([^"]+)"/g)) found.push(match[1])
      at = block.lastIndex = end + 1
      if (line.includes(')')) break
    }
  }
  for (const match of text.matchAll(/^[ \t]*import\s+(?:[\w.]+\s+)?"([^"\n]+)"/gm)) found.push(match[1])
  return found
}

/**
 * Everything the file asks for, nearly as written: "./utils", "react",
 * "a.b|c" (see pythonImports), "github.com/x/y/z". Most will be packages from
 * outside the repo. resolve.ts works out which ones are files in it.
 */
export function extractImports(path: string, text: string): string[] {
  const language = importLanguageOf(path)
  if (!language) return []
  // Files from Windows end their lines with two characters.
  const lines = text.replaceAll('\r\n', '\n')
  let found: string[]
  if (language === 'js') found = [...jsImports(lines), ...matches(lines, JS_PATTERNS)]
  else if (language === 'css') found = cssImports(lines)
  else if (language === 'python') found = pythonImports(lines)
  else found = goImports(lines)
  return [...new Set(found)]
}
