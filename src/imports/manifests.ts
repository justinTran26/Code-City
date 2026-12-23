/**
 * Reads the files that give a project its name: package.json and go.mod.
 *
 * An import such as "@shop/ui" or "example.com/shop/db" names a project, not a
 * folder. Only these files say which folder that project is in, so without them
 * such an import is left out: no link is better than a wrong one.
 */

/** A JavaScript package that lives in the repo. */
export type JsPackage = {
  dir: string // its folder. "" is the top of the repo
  /** What `import 'name'` may open, as written in package.json, best first: "./dist/index.js". */
  entry: string[]
  /** The same for `import 'name/part'`, by part: "./client". */
  parts: Map<string, string[]>
  /** The same for the parts with a "*" in them: "./features/*". */
  patterns: [part: string, targets: string[]][]
}

const SKIPPED_FOLDERS = new Set(['node_modules', 'bower_components', 'vendor', 'third_party', 'dist', 'build'])

export function isImportManifest(path: string): boolean {
  const parts = path.split('/')
  const name = parts[parts.length - 1]
  return (name === 'package.json' || name === 'go.mod') && !parts.some((part) => SKIPPED_FOLDERS.has(part))
}

/** Which of the files under different conditions an ordinary import opens. Lower comes first. */
function conditionRank(condition: string): number {
  if (condition === 'source') return 0
  if (condition === 'default') return 1
  if (['import', 'module', 'require', 'node', 'browser', 'development', 'production'].includes(condition)) return 2
  // Type files are not where the code is. The rest are special places to run: "react-server", "workerd", "deno".
  return condition === 'types' ? 4 : 3
}

/** Real ones are two or three conditions deep. Anything far deeper is there to break a program. */
const DEEPEST_EXPORTS = 20
/** The same goes for the number of files behind one name, and the number of names with a "*". Each import has to try them all. */
const MOST_TARGETS = 20
const MOST_PATTERNS = 200

/** Every file named anywhere inside an "exports" value, which may be nested by condition, best first. */
function filesIn(value: unknown): string[] {
  const found: { file: string; rank: number }[] = []
  const visit = (each: unknown, rank: number, depth: number) => {
    if (depth > DEEPEST_EXPORTS) return
    if (typeof each === 'string') found.push({ file: each, rank })
    else if (Array.isArray(each)) for (const item of each) visit(item, rank, depth + 1)
    else if (typeof each === 'object' && each !== null) for (const [condition, item] of Object.entries(each)) visit(item, Math.max(rank, conditionRank(condition)), depth + 1)
  }
  visit(value, 0, 0)
  return found.sort((a, b) => a.rank - b.rank).slice(0, MOST_TARGETS).map(({ file }) => file)
}

/** Null when the text is not valid JSON or gives no name: many package.json files only say {"type": "module"}. */
export function readPackageJson(dir: string, text: string): (JsPackage & { name: string }) | null {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof json !== 'object' || json === null) return null
  const { name, source, module, main, types, exports } = json as Record<string, unknown>
  if (typeof name !== 'string' || name === '') return null

  const parts = new Map<string, string[]>()
  const patterns: JsPackage['patterns'] = []
  let fromExports: string[] = []
  const isByPart = typeof exports === 'object' && exports !== null && !Array.isArray(exports) && Object.keys(exports).some((key) => key.startsWith('.'))
  if (isByPart) {
    for (const [part, value] of Object.entries(exports as Record<string, unknown>)) {
      if (part === '.') fromExports = filesIn(value)
      else if (!part.includes('*')) parts.set(part, filesIn(value))
      else if (patterns.length < MOST_PATTERNS) patterns.push([part, filesIn(value)])
    }
  } else fromExports = filesIn(exports)
  const entry = [...filesIn(source), ...fromExports, ...filesIn(module), ...filesIn(main), ...filesIn(types)]
  return { name, dir, entry, parts, patterns }
}

/** The module path in a go.mod file: "module example.com/shop/pay". */
export function readGoMod(text: string): string | null {
  return /^[ \t]*module[ \t]+"?([^\s"]+)/m.exec(text)?.[1] ?? null
}
