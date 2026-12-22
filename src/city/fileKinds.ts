/**
 * Sorts every file into a kind, using nothing but its path. Each kind is
 * drawn differently, so the parts of a repo every developer knows can be
 * recognized on sight:
 *
 *   code       an ordinary building
 *   test       a building site: half-built towers with a steel frame on top, hazard stripes, cranes
 *   docs       a park: a lawn with trees
 *   style      a mural: walls painted in bold blocks of color (stylesheets and themes)
 *   util       a building with a power pylon on its roof (the city's utilities)
 *   tool       a workshop: a roller door, and a hammer and wrench on the roof (scripts, CI, tooling)
 *   config     a control box: a low cabinet with sliders on top (settings and dotfiles)
 *   example    a show home: pale walls, a white frame and a flag (examples, demos, playgrounds, templates)
 *   generated  a warehouse: low, wide and windowless
 *   asset      a billboard: images, fonts and other files with no lines of code
 *
 * The rules are simple name checks. They will sometimes be wrong (a folder
 * called "spec" that holds a file format, say), which is fine for a picture
 * of a repo. When more than one rule matches, the order is: generated, asset,
 * test, example, docs, style, tool, util, config.
 */

import { isManifest } from './landmarks.ts'
import { isAsset, isProgrammingLanguage, languageOf } from './languages.ts'

export type FileKind = 'code' | 'test' | 'docs' | 'style' | 'util' | 'tool' | 'config' | 'example' | 'generated' | 'asset'

export type KindInfo = {
  kind: FileKind
  /** Short name for lists: "Tests". */
  label: string
  /** What one file of this kind is called: "Test file". */
  one: string
  /** What it looks like in the city. */
  drawnAs: string
  /** The same in a word or two, for the legend: "steel-frame tower". */
  look: string
  /** Color of its mark in the legend. */
  color: string
}

export const KINDS: Record<FileKind, KindInfo> = {
  code: { kind: 'code', label: 'Code', one: 'Code file', drawnAs: 'building', look: 'building', color: '#8fa8c8' },
  test: { kind: 'test', label: 'Tests', one: 'Test file', drawnAs: 'tower with a steel frame on top', look: 'steel-frame tower', color: '#f5b301' },
  docs: { kind: 'docs', label: 'Docs', one: 'Documentation file', drawnAs: 'park', look: 'park', color: '#3f9b57' },
  style: { kind: 'style', label: 'Styles', one: 'Stylesheet', drawnAs: 'mural', look: 'mural', color: '#e056c1' },
  util: {
    kind: 'util',
    label: 'Utils',
    one: 'Utility or helper file',
    drawnAs: 'building with a power pylon on the roof',
    look: 'pylon',
    color: '#38bdf8',
  },
  tool: {
    kind: 'tool',
    label: 'Tools',
    one: 'Script or tool file',
    drawnAs: 'workshop with a hammer and a wrench on the roof',
    look: 'workshop',
    color: '#f97316',
  },
  config: {
    kind: 'config',
    label: 'Config',
    one: 'Config file',
    drawnAs: 'low control box with sliders on top',
    look: 'control box',
    color: '#5eead4',
  },
  example: {
    kind: 'example',
    label: 'Examples',
    one: 'Example, demo or template file',
    drawnAs: 'show home with pale walls, a white frame and a flag',
    look: 'show home',
    color: '#f3ead2',
  },
  generated: {
    kind: 'generated',
    label: 'Generated',
    one: 'Generated or vendored file',
    drawnAs: 'warehouse',
    look: 'warehouse',
    color: '#5b6880',
  },
  asset: {
    kind: 'asset',
    label: 'Assets',
    one: 'Image, font or media file',
    drawnAs: 'billboard',
    look: 'billboard',
    color: '#f06ba8',
  },
}

/** The kinds that get their own entry in the legend, in the order shown. */
export const SPECIAL_KINDS: FileKind[] = ['test', 'example', 'docs', 'style', 'util', 'tool', 'config', 'generated', 'asset']

// Folders whose whole contents count as one kind.
const GENERATED_FOLDERS = new Set([
  'dist',
  'vendor',
  'vendored',
  'node_modules',
  'bower_components',
  'third_party',
  'third-party',
  'thirdparty',
  'generated',
  '__generated__',
  '__snapshots__',
  '.yarn',
  'flow-typed',
])
const TEST_FOLDERS = new Set([
  'test',
  'tests',
  '__tests__',
  'spec',
  'specs',
  'e2e',
  'testing',
  'testdata',
  'fixtures',
  '__fixtures__',
  '__mocks__',
  '__tests_dts__',
  '__e2e__',
  'cypress',
  'test-utils',
])
const DOCS_FOLDERS = new Set(['docs', 'doc', 'documentation'])
// Stylesheets are found by their extension, so folders called "css" or "scss" are not listed: they would also catch the scripts kept beside them.
const STYLE_FOLDERS = new Set(['styles', 'style', 'stylesheets', 'themes', 'theme'])
const TOOL_FOLDERS = new Set(['tools', 'tool', 'tooling', 'scripts', 'script', 'bin', 'ci', 'hack', '.github', '.circleci', '.husky', '.devcontainer'])
const UTIL_FOLDERS = new Set(['utils', 'util', 'utilities', 'utility', 'helpers', 'helper'])
const CONFIG_FOLDERS = new Set(['config', 'configs', '.config', 'conf', 'settings'])
/** At the top of a project, even the code in one of these is config: config/routes.rb. Deeper down, or in a folder called "settings", code is the product's own. */
const CONFIG_CODE_FOLDERS = new Set(['config', 'configs', '.config'])
const EXAMPLE_FOLDERS = new Set(['examples', 'example', 'playground', 'playgrounds', 'demo', 'demos', 'samples', 'sample', 'starters', 'boilerplate'])
/** These hold either projects to start from or the pages of the product itself. See findStarterFolders. */
const TEMPLATE_FOLDERS = new Set(['templates', 'template'])
const PROJECT_CONTAINERS = new Set(['apps', 'packages', 'services', 'libs', 'crates', 'cmd'])

// Settings a tool reads: tsconfig.json, vite.config.ts, vitest.config.e2e.ts, setup.cfg, turbo.json...
const CONFIG_NAME =
  /^(tsconfig(\..+)?\.json|jsconfig\.json|.+\.config([.-][a-z0-9-]+)?\.(js|cjs|mjs|ts|cts|mts|json)|setup\.cfg|tox\.ini|pytest\.ini|mypy\.ini|ruff\.toml|pnpm-workspace\.yaml|netlify\.toml|vercel\.json|(turbo|nx|lerna|biome|deno)\.jsonc?)$/
// The file that registers a project. At the top of a project it is a landmark (the town hall).
const MANIFEST_NAME = /^(package\.json|composer\.json|go\.mod|build\.gradle(\.kts)?|gemfile|mix\.exs|setup\.py|.+\.(csproj|fsproj|gemspec))$/

// Lists of exact dependency versions, written by a package manager.
const LOCKFILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'go.sum', 'bun.lockb'])
const GENERATED_NAME = /(\.min\.(js|mjs|css)|\.bundle\.js|\.map|\.snap|\.lock|\.pb\.go|_pb2\.py|\.g\.dart)$|\.generated\.|\.gen\.|_generated\.|^zz_generated\./

// foo.test.ts, foo.spec.js, foo-test.js, foo_test.go, test_foo.py, foo_spec.rb, foo.cy.ts, foo.e2e.ts, conftest.py
const TEST_NAME = /(\.|_|-)(test|spec)(\.|-d\.)|\.(cy|e2e)\.[a-z]+$|^test_|^conftest\.py$/
// testUtils.ts, test-helpers.js, FizzTestUtils.js, vitest.setup.ts: helpers for tests are part of the tests.
const TEST_HELPER_NAME = /(^|[-_.])test[-_.]?(utils?|helpers?)\.|Test(Utils?|Helpers?)\.|^(vitest|jest)[-.]?setup/i
// A workflow called "build_and_test.yml" runs tests. It is not one.
const NEVER_A_TEST = new Set(['yml', 'yaml', 'sh', 'bash'])
// FooTest.java, FooTests.cs, FooSpec.scala. Capital letter needed, so "Contest.java" does not count.
const TEST_NAME_CAPITAL = /[a-z0-9](Test|Tests|Spec)\.[A-Za-z]+$/

const DOCS_EXTENSIONS = new Set(['md', 'mdx', 'markdown', 'rst', 'adoc'])
// Files such as LICENSE, README.txt or CHANGELOG. Only counted with no extension or a plain-text one.
const DOCS_NAME =
  /^(readme|licen[sc]e|unlicense|copying|notice|authors|contributors|maintainers|changelog|changes|history|contributing|code_of_conduct|security|patents)([-_.].*)?$/
// LICENSE_APACHE and COPYING.LESSER have an "extension" that is really part of the name.
const LICENSE_NAME = /^(licen[sc]e|unlicense|copying)([-_.].*)?$/
const PLAIN_EXTENSIONS = new Set(['', 'txt', 'md', 'rst', 'adoc'])

const STYLE_EXTENSIONS = new Set(['css', 'scss', 'sass', 'less', 'styl', 'pcss'])
// Shell scripts and the files that drive a build.
const TOOL_EXTENSIONS = new Set(['sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd'])
const TOOL_NAME = /^(makefile|justfile|rakefile|jenkinsfile|taskfile\.ya?ml|gulpfile\..+|gruntfile\..+|dockerfile(\..+)?|.+\.dockerfile)$/
// utils.ts, helpers.py, string_utils.go, dateUtil.java
const UTIL_NAME = /(^|[-_.])(utils?|helpers?)\.[a-z0-9]+$|[a-z0-9](Utils?|Helpers?)\.[A-Za-z0-9]+$/

/**
 * The kind of file a folder is for, going by its name alone: "tests" is a
 * test folder, "utils" a utilities folder. Null for every other name. A
 * merged chain of folders ("src/utils") counts if any part of it matches.
 * Only a suggestion: the caller checks that the files inside agree.
 */
export function folderKind(name: string): FileKind | null {
  const parts = name.toLowerCase().split('/')
  const has = (names: Set<string>) => parts.some((part) => names.has(part))
  if (has(GENERATED_FOLDERS)) return null // a warehouse district needs no zone of its own
  if (has(TEST_FOLDERS)) return 'test'
  if (isExampleFolder(parts) || has(TEMPLATE_FOLDERS)) return 'example'
  if (has(DOCS_FOLDERS)) return 'docs'
  if (has(STYLE_FOLDERS)) return 'style'
  if (has(TOOL_FOLDERS)) return 'tool'
  if (has(UTIL_FOLDERS)) return 'util'
  if (has(CONFIG_FOLDERS)) return 'config'
  return null
}

/**
 * True inside an examples, demo, playground or starter template folder.
 * `apps/playground` is the exception: a folder directly inside apps/ or
 * packages/ is a product, whatever it is called.
 */
function isExampleFolder(folders: string[], starters: ReadonlySet<string> = NONE): boolean {
  return folders.some((folder, index) => {
    const isStarter = TEMPLATE_FOLDERS.has(folder) && (starters.has(folders.slice(0, index + 1).join('/')) || (index > 0 && folders[index - 1].startsWith('create-')))
    if (!EXAMPLE_FOLDERS.has(folder) && !folder.startsWith('template-') && !isStarter) return false
    return !(index > 0 && PROJECT_CONTAINERS.has(folders[index - 1]))
  })
}

const NONE: ReadonlySet<string> = new Set()

/**
 * The folders called "templates" that hold projects to start from: there is a
 * package.json, a go.mod or the like somewhere inside. Any other folder with
 * that name holds pages, emails or charts, which are a part of the product.
 * Written in lower case, ready for kindOf.
 */
export function findStarterFolders(paths: Iterable<string>): ReadonlySet<string> {
  const found = new Set<string>()
  for (const path of paths) {
    const parts = path.toLowerCase().split('/')
    if (!isManifest(parts[parts.length - 1])) continue
    for (let index = 0; index < parts.length - 1; index++) if (TEMPLATE_FOLDERS.has(parts[index])) found.add(parts.slice(0, index + 1).join('/'))
  }
  return found
}

/** tsconfig.json, vite.config.ts, .eslintrc, .gitignore, package.json: the files that set a project up. */
export function isConfigName(fileName: string): boolean {
  const name = fileName.toLowerCase()
  return CONFIG_NAME.test(name) || MANIFEST_NAME.test(name) || (name.startsWith('.') && !name.endsWith('.md'))
}

/** `starters` is what findStarterFolders found in the same repo. */
export function kindOf(path: string, starters: ReadonlySet<string> = NONE): FileKind {
  const parts = path.split('/')
  const name = parts[parts.length - 1]
  const lowerName = name.toLowerCase()
  const folders = parts.slice(0, -1).map((part) => part.toLowerCase())
  const dot = lowerName.lastIndexOf('.')
  const extension = dot > 0 ? lowerName.slice(dot + 1) : ''

  if (folders.some((folder) => GENERATED_FOLDERS.has(folder))) return 'generated'
  if (LOCKFILES.has(lowerName) || GENERATED_NAME.test(lowerName)) return 'generated'

  // Archives and compiled binaries were built by a machine, so they are stored in a warehouse.
  if (languageOf(name).name === 'Binary') return 'generated'
  // A picture is a picture wherever it is kept: a screenshot in a tests folder is not a test.
  if (isAsset(languageOf(name))) return 'asset'

  if (folders.some((folder) => TEST_FOLDERS.has(folder))) return 'test'
  if (!NEVER_A_TEST.has(extension)) {
    if (TEST_NAME.test(lowerName) || TEST_NAME_CAPITAL.test(name) || TEST_HELPER_NAME.test(name)) return 'test'
  }

  // Everything else in an example app is part of the show: its code, its config and its README alike.
  if (isExampleFolder(folders, starters)) return 'example'

  // In a docs folder, the pages are parks. The code that builds the docs site (conf.py, a Vue theme) is still code.
  const inDocs = folders.some((folder) => DOCS_FOLDERS.has(folder))
  if (inDocs && !isProgrammingLanguage(languageOf(name)) && !TOOL_NAME.test(lowerName) && !TOOL_EXTENSIONS.has(extension)) return 'docs'
  if (DOCS_EXTENSIONS.has(extension)) return 'docs'
  if (PLAIN_EXTENSIONS.has(extension) && DOCS_NAME.test(lowerName)) return 'docs'
  if (LICENSE_NAME.test(lowerName) && !isProgrammingLanguage(languageOf(name))) return 'docs' // but not src/license.js

  if (STYLE_EXTENSIONS.has(extension) || folders.some((folder) => STYLE_FOLDERS.has(folder))) return 'style'

  // `src/tools` holds the product's own code (an agent's tools, say). `tools/` at the top holds tooling.
  const beforeSrc = folders.includes('src') ? folders.slice(0, folders.indexOf('src')) : folders
  if (beforeSrc.some((folder) => TOOL_FOLDERS.has(folder))) return 'tool'
  if (TOOL_EXTENSIONS.has(extension) || TOOL_NAME.test(lowerName)) return 'tool'

  if (folders.some((folder) => UTIL_FOLDERS.has(folder))) return 'util'
  if (UTIL_NAME.test(lowerName) || UTIL_NAME.test(name)) return 'util'

  const isCode = isProgrammingLanguage(languageOf(name))
  if (!isCode && folders.some((folder) => CONFIG_FOLDERS.has(folder))) return 'config'
  const topFolder = folders.length > 2 && PROJECT_CONTAINERS.has(folders[0]) ? folders[2] : folders[0]
  if (isCode && CONFIG_CODE_FOLDERS.has(topFolder)) return 'config'
  if (isConfigName(name) || languageOf(name).name === 'YAML/TOML') return 'config'

  return 'code'
}
