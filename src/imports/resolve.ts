import { importLanguageOf, type ImportLanguage } from './extract.ts'
import { readGoMod, readPackageJson, type JsPackage } from './manifests.ts'

/**
 * Works out which file in the repo an import points at, if any.
 *
 * It needs the list of file paths, and the text of the package.json and go.mod
 * files, which say what each project in the repo is called. Imports of packages
 * from outside the repo resolve to nothing, and are left out of the city: there
 * is no building for them to drive to. The same goes for an import that cannot
 * be pinned to one file. A missing link is better than a wrong one.
 */

const JS_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.d.ts', '.vue', '.svelte', '.json', '.css', '.scss']
/** TypeScript is written with the extension the built file will have: "./util.js" means util.ts. */
const JS_SWAPS: Record<string, string[]> = { '.js': ['.ts', '.tsx', '.jsx'], '.jsx': ['.tsx'], '.mjs': ['.mts'], '.cjs': ['.cts'] }
const JS_ENTRIES = ['src/index', 'index', 'src/main', 'lib/index', 'main']
/** Folders that hold built files. package.json points into them, but the repo holds the source they are built from. */
const BUILT_FOLDERS = new Set(['dist', 'lib', 'build', 'out', 'es', 'esm', 'cjs'])
/** A package in one of these is there to be tested or shown, so it gives way to a real package with the same name. */
const STAND_IN_FOLDERS = new Set(['test', 'tests', '__tests__', 'fixtures', '__fixtures__', 'e2e', 'examples', 'example', 'playground', 'playgrounds', 'demo', 'demos', 'templates', 'template'])
/** Python's own modules. "import typing" always means Python's, even beside a file called typing.py. */
const PYTHON_BUILT_IN = new Set(
  (
    '__future__ abc argparse array ast asyncio atexit base64 bdb binascii bisect builtins bz2 calendar cgi cmath cmd code codecs codeop collections colorsys ' +
    'compileall concurrent configparser contextlib contextvars copy copyreg cProfile csv ctypes curses dataclasses datetime dbm decimal difflib dis doctest ' +
    'email encodings enum errno faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc getopt getpass gettext glob graphlib grp gzip hashlib ' +
    'heapq hmac html http imaplib importlib inspect io ipaddress itertools json keyword linecache locale logging lzma mailbox marshal math mimetypes mmap ' +
    'multiprocessing netrc numbers operator optparse os pathlib pdb pickle pickletools pkgutil platform plistlib poplib posix posixpath pprint profile pstats pty pwd ' +
    'py_compile pyclbr pydoc queue quopri random re readline reprlib resource runpy sched secrets select selectors shelve shlex shutil signal site smtplib socket ' +
    'socketserver sqlite3 ssl stat statistics string stringprep struct subprocess symtable sys sysconfig syslog tarfile telnetlib tempfile termios textwrap ' +
    'threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle types typing unicodedata unittest urllib uuid venv warnings wave ' +
    'weakref webbrowser winreg winsound wsgiref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo'
  ).split(' '),
)
const CSS_EXTENSIONS = ['.css', '.scss', '.sass', '.less']

/** "a/b/../c/./d" -> "a/c/d". Null when it climbs out of the repo. */
function normalize(path: string): string | null {
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else parts.push(part)
  }
  return parts.join('/')
}

function dirOf(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash)
}

function join(dir: string, rest: string): string {
  return dir && rest ? `${dir}/${rest}` : dir || rest
}

export type Resolver = (fromPath: string, specifier: string) => string | null

/**
 * Builds a resolver for one repo from the paths of all its files.
 * `manifests` holds the text of its package.json and go.mod files, by path.
 */
export function createResolver(paths: readonly string[], manifests: ReadonlyMap<string, string> = new Map()): Resolver {
  const files = new Set(paths)
  const dirs = new Set<string>()
  // Folders that hold Go files, and the first ordinary file in each, which stands for the whole package.
  const goPackages = new Map<string, string>()

  for (const path of paths) {
    for (let dir = dirOf(path); dir !== '' && !dirs.has(dir); dir = dirOf(dir)) dirs.add(dir)
    const name = path.slice(path.lastIndexOf('/') + 1)
    const dir = dirOf(path)
    if (name.endsWith('.go') && !name.endsWith('_test.go')) {
      const folder = dir.slice(dir.lastIndexOf('/') + 1)
      const current = goPackages.get(dir)
      // The file named after its folder speaks for the package. Failing that, the first by name.
      if (!current || name === `${folder}.go` || (current.slice(current.lastIndexOf('/') + 1) !== `${folder}.go` && path < current)) {
        goPackages.set(dir, path)
      }
    }
  }

  // The projects in the repo, by the name other files import them by.
  const jsPackages = new Map<string, JsPackage | null>()
  const isStandIn = (dir: string) => dir.split('/').some((part) => STAND_IN_FOLDERS.has(part.toLowerCase()))
  const goModules: { name: string; dir: string }[] = []
  for (const [path, text] of manifests) {
    const dir = dirOf(path)
    if (path.endsWith('go.mod')) {
      const name = readGoMod(text)
      if (name) goModules.push({ name, dir })
      continue
    }
    const found = readPackageJson(dir, text)
    if (!found) continue
    const known = jsPackages.get(found.name)
    if (known && isStandIn(known.dir) !== isStandIn(dir)) {
      if (isStandIn(known.dir)) jsPackages.set(found.name, found)
    }
    // Two alike with one name: we cannot tell which is meant, so neither is.
    else jsPackages.set(found.name, jsPackages.has(found.name) ? null : found)
  }
  // The longest name first, so a module inside another module wins.
  goModules.sort((a, b) => b.name.length - a.name.length)

  /** A JavaScript path with no extension tried as a file, then as a folder with an index. */
  function jsFile(base: string | null): string | null {
    if (base === null) return null
    if (files.has(base)) return base
    for (const [written, real] of Object.entries(JS_SWAPS)) {
      if (!base.endsWith(written)) continue
      for (const extension of real) if (files.has(base.slice(0, -written.length) + extension)) return base.slice(0, -written.length) + extension
    }
    for (const extension of JS_EXTENSIONS) if (files.has(base + extension)) return base + extension
    if (dirs.has(base)) for (const extension of JS_EXTENSIONS) if (files.has(`${base}/index${extension}`)) return `${base}/index${extension}`
    return null
  }

  /**
   * The source of a file that package.json names. It mostly names a built file
   * ("./dist/node/index.js") that is not in the repo, so look for what it is
   * built from ("src/node/index.ts") first.
   */
  function jsSource(dir: string, target: string): string | null {
    const path = normalize(target)
    if (!path) return null
    const parts = path.split('/')
    const bare = (each: string) => each.replace(/(\.d)?\.[cm]?[jt]sx?$/, '')
    if (parts.length > 1 && BUILT_FOLDERS.has(parts[0])) {
      const rest = bare(parts.slice(1).join('/'))
      const deeper = parts.length > 2 && BUILT_FOLDERS.has(parts[1]) ? bare(parts.slice(2).join('/')) : null
      for (const each of deeper === null ? [`src/${rest}`, rest] : [`src/${rest}`, `src/${deeper}`, deeper]) {
        const found = jsFile(join(dir, each))
        if (found) return found
      }
    }
    return jsFile(join(dir, path)) ?? jsFile(join(dir, bare(path)))
  }

  /** The files package.json gives for "name/rest", with any "*" filled in. */
  function targetsOf(parts: JsPackage['parts'], rest: string): string[] {
    const exact = parts.get(`./${rest}`)
    if (exact) return exact
    for (const [part, targets] of parts) {
      const star = part.indexOf('*')
      if (star === -1) continue
      const before = part.slice(2, star)
      const after = part.slice(star + 1)
      if (rest.length < before.length + after.length || !rest.startsWith(before) || !rest.endsWith(after)) continue
      const middle = rest.slice(before.length, rest.length - after.length)
      return targets.map((target) => target.replaceAll('*', middle))
    }
    return []
  }

  function jsPackageFile({ dir, entry, parts }: JsPackage, rest: string): string | null {
    for (const target of rest ? targetsOf(parts, rest) : entry) {
      const found = jsSource(dir, target)
      if (found) return found
    }
    if (rest) return jsFile(join(dir, rest)) ?? jsFile(join(dir, `src/${rest}`))
    for (const usual of JS_ENTRIES) {
      const found = jsFile(join(dir, usual))
      if (found) return found
    }
    return null
  }

  function resolveJs(from: string, specifier: string): string | null {
    const clean = specifier.split('?')[0].split('#')[0]
    if (clean.startsWith('./') || clean.startsWith('../') || clean === '.' || clean === '..') return jsFile(normalize(join(dirOf(from), clean)))
    if (clean.startsWith('/')) return jsFile(normalize(clean)) ?? jsFile(normalize(`public${clean}`))
    // "@/x" and "~/x" mean "from this project's source folder": try every folder above the file.
    if (clean.startsWith('@/') || clean.startsWith('~/')) {
      const rest = clean.slice(2)
      for (let dir = dirOf(from); ; dir = dirOf(dir)) {
        const found = jsFile(join(dir, `src/${rest}`)) ?? jsFile(join(dir, rest))
        if (found) return found
        if (dir === '') return null
      }
    }
    // A package that lives in this repo: "react-dom/client", "@scope/name".
    const parts = clean.split('/')
    const named = clean.startsWith('@') ? parts.slice(0, 2) : parts.slice(0, 1)
    const found = jsPackages.get(named.join('/'))
    return found ? jsPackageFile(found, parts.slice(named.length).join('/')) : null
  }

  function pythonModule(root: string, dotted: string): string | null {
    const base = join(root, dotted.split('.').join('/'))
    if (files.has(`${base}.py`)) return `${base}.py`
    if (files.has(`${base}/__init__.py`)) return `${base}/__init__.py`
    if (files.has(`${base}.pyi`)) return `${base}.pyi`
    return null
  }

  function pythonPath(from: string, dotted: string): string | null {
    const dots = /^\.*/.exec(dotted)![0].length
    const rest = dotted.slice(dots)
    if (dots > 0) {
      // One dot is this file's folder, each further dot is one folder up.
      let dir = dirOf(from)
      for (let up = 1; up < dots; up++) {
        if (dir === '') return null
        dir = dirOf(dir)
      }
      if (rest === '') return files.has(join(dir, '__init__.py')) ? join(dir, '__init__.py') : null
      return pythonModule(dir, rest)
    }
    if (rest === '' || PYTHON_BUILT_IN.has(rest.split('.')[0])) return null
    // An absolute import starts at a folder Python searches: one above the file that is not itself a package.
    // Inside a package, "import helpers" does not find the helpers.py next to the file. Only "from . import" does.
    const isPackage = (dir: string) => files.has(join(dir, '__init__.py')) || files.has(join(dir, '__init__.pyi'))
    for (let dir = dirOf(from); ; dir = dirOf(dir)) {
      const found = isPackage(dir) ? null : (pythonModule(dir, rest) ?? pythonModule(join(dir, 'src'), rest))
      if (found) return found
      if (dir === '') return null
    }
  }

  /** "a.b|c" is "from a.b import c": the module a.b.c if there is one, otherwise a.b itself. */
  function resolvePython(from: string, specifier: string): string | null {
    const [base, name] = specifier.split('|')
    if (name === undefined) return pythonPath(from, base)
    return pythonPath(from, base.endsWith('.') ? `${base}${name}` : `${base}.${name}`) ?? pythonPath(from, base)
  }

  function resolveGo(from: string, specifier: string): string | null {
    // An import path is the module's name, from go.mod, and then the folder inside that module.
    const module = goModules.find(({ name }) => specifier === name || specifier.startsWith(`${name}/`))
    if (!module) return null
    const found = goPackages.get(join(module.dir, specifier.slice(module.name.length + 1)))
    return found && dirOf(found) !== dirOf(from) ? found : null
  }

  function resolveCss(from: string, specifier: string): string | null {
    if (/^(https?:)?\/\//.test(specifier) || specifier.startsWith('data:')) return null
    const base = normalize(specifier.startsWith('/') ? specifier : join(dirOf(from), specifier))
    if (base === null) return null
    if (files.has(base)) return base
    const partial = join(dirOf(base), `_${base.slice(base.lastIndexOf('/') + 1)}`)
    for (const extension of CSS_EXTENSIONS) {
      if (files.has(base + extension)) return base + extension
      if (files.has(partial + extension)) return partial + extension
    }
    return null
  }

  const byLanguage: Record<ImportLanguage, Resolver> = { js: resolveJs, python: resolvePython, go: resolveGo, css: resolveCss }

  return (fromPath, specifier) => {
    const language = importLanguageOf(fromPath)
    if (!language) return null
    const found = byLanguage[language](fromPath, specifier)
    return found === fromPath ? null : found
  }
}
