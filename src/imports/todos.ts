import { importLanguageOf, type ImportLanguage } from './extract.ts'

/**
 * Counts the TODO and FIXME notes in a file. Only notes in comments count, and
 * only in capital letters, the way developers write them: a to-do list app is
 * full of the word "todo" and has nothing left to do.
 *
 * Like the imports, this is pattern matching. Texts in quotes are stepped over,
 * so that "https://..." is not taken for the start of a comment.
 */
type Rules = {
  /** Where a comment or a text in quotes can start. */
  start: RegExp
  /** Those that run on over many lines, and how each one ends. */
  long: Record<string, string>
}
const SLASHES: Rules = { start: /["']|\/\*|\/\//g, long: { '/*': '*/' } }
const RULES: Record<ImportLanguage, Rules> = {
  js: { start: /["']|\/\*|\/\/|<!--/g, long: { '/*': '*/', '<!--': '-->' } },
  css: SLASHES,
  go: SLASHES,
  python: { start: /"""|'''|["']|#/g, long: { '"""': '"""', "'''": "'''" } },
}
const COMMENT_STARTS = new Set(['/*', '//', '<!--', '#'])

/** Where the text in quotes that starts at `from` ends. When it does not end on its line, `closed` is false and `end` is the end of the line. */
function endOfQuoted(text: string, from: number): { end: number; closed: boolean } {
  const quote = text[from]
  let at = from + 1
  for (; at < text.length && text[at] !== '\n'; at++) {
    if (text[at] === quote) return { end: at + 1, closed: true }
    if (text[at] === '\\' && text[at + 1] !== '\n') at++
  }
  return { end: at, closed: false }
}

/** The comments in a text, in one walk through it, whatever is in it. */
function commentsIn(text: string, { start, long }: Rules): string[] {
  const comments: string[] = []
  const neverEnds = new Set<string>()
  // Up to where a quote of each kind is known to have no partner. An apostrophe in a word is one.
  const alone: Record<string, number> = { '"': 0, "'": 0 }
  start.lastIndex = 0
  for (let token = start.exec(text); token; token = start.exec(text)) {
    const [mark] = token
    const from = token.index
    if (mark in long) {
      const end = neverEnds.has(mark) ? -1 : text.indexOf(long[mark], start.lastIndex)
      if (end === -1) neverEnds.add(mark)
      else {
        start.lastIndex = end + long[mark].length
        if (COMMENT_STARTS.has(mark)) comments.push(text.slice(from, start.lastIndex))
      }
    } else if (COMMENT_STARTS.has(mark)) {
      const lineEnd = text.indexOf('\n', from)
      start.lastIndex = lineEnd === -1 ? text.length : lineEnd
      comments.push(text.slice(from, start.lastIndex))
    } else if (from >= alone[mark]) {
      const { end, closed } = endOfQuoted(text, from)
      if (closed) start.lastIndex = end
      else alone[mark] = end
    }
  }
  return comments
}

const NOTE = /\b(?:TODO|FIXME)\b/

/** How many lines of the file's comments hold a TODO or FIXME note. */
export function countTodos(path: string, text: string): number {
  const language = importLanguageOf(path)
  // Most files have none, and this is far quicker than looking for their comments.
  if (!language || !NOTE.test(text)) return 0
  let count = 0
  for (const comment of commentsIn(text, RULES[language])) {
    if (NOTE.test(comment)) count += comment.split('\n').filter((line) => NOTE.test(line)).length
  }
  return count
}
