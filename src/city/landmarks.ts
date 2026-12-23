/**
 * Landmarks: the handful of files every developer knows by name. Each one is
 * drawn as its own building with its own outline, so it can be found at a
 * glance, the way you would find the town hall in a real city.
 *
 *   library    README              where you go to read up on the project
 *   court      LICENSE             the law: what you may and may not do with the code
 *   townhall   package.json, ...   the manifest: the project's name and what it depends on
 *   vault      lockfiles           dependency versions, locked away
 *   dock       Dockerfile          shipping containers
 *   factory    CI workflows        the assembly line that builds and tests every change
 *   control    config files        the control room: the settings everything else follows
 *   gate       main.*, index.*     the entry point: where the program starts, or a package's way in
 *
 * A file is picked out by its name and where it is, nothing else. READMEs,
 * licenses, manifests, lockfiles and config only count at the top of the repo
 * or the top of a sector, and each project gets at most one of each landmark
 * (see `landmarkRank`), so a repo does not fill up with a hundred town halls.
 *
 * landmarkShapes.ts holds the 3D shapes. This file only says which file is what.
 */

import { isProgrammingLanguage, languageOf } from './languages.ts'

export type LandmarkKind = 'library' | 'court' | 'townhall' | 'vault' | 'dock' | 'factory' | 'control' | 'gate'

export type LandmarkInfo = {
  kind: LandmarkKind
  /** What the building is: "Library". */
  label: string
  /** The file it stands for, for the legend: "README". */
  file: string
  /** One sentence on why this building, for the details panel and the tour. */
  why: string
  /** How tall the shape is, as a multiple of how wide it is. */
  tall: number
}

export const LANDMARKS: Record<LandmarkKind, LandmarkInfo> = {
  library: {
    kind: 'library',
    label: 'Library',
    file: 'README',
    why: 'The README gives information about the project. Thus it is a library with an open book on the roof.',
    tall: 0.98,
  },
  court: {
    kind: 'court',
    label: 'Courthouse',
    file: 'LICENSE',
    why: 'The license is the law of the repo. It tells you what you can do with the code and what you must not do.',
    tall: 1.02,
  },
  townhall: {
    kind: 'townhall',
    label: 'Town hall',
    file: 'Manifest',
    why: 'The manifest records the name, the version and the dependencies of the project.',
    tall: 1.32,
  },
  vault: {
    kind: 'vault',
    label: 'Vault',
    file: 'Lockfile',
    why: 'The lockfile records the exact version of each dependency. The vault keeps these versions safe.',
    tall: 1.02,
  },
  dock: {
    kind: 'dock',
    label: 'Container dock',
    file: 'Dockerfile',
    why: 'Docker puts the code into containers. The dock is the place for these containers.',
    tall: 0.82,
  },
  factory: {
    kind: 'factory',
    label: 'Factory',
    file: 'CI workflow',
    why: 'The CI workflow builds and tests each change. It is the assembly line of the repo.',
    tall: 0.86,
  },
  control: {
    kind: 'control',
    label: 'Control room',
    file: 'Config',
    why: 'The config file contains settings. These settings control how the tools build and examine the code.',
    tall: 0.9,
  },
  gate: {
    kind: 'gate',
    label: 'City gate',
    file: 'Entry point',
    why: 'The entry point is the file where the program starts.',
    tall: 1.15,
  },
}

/** The order landmarks are listed in. */
export const LANDMARK_KINDS: LandmarkKind[] = ['library', 'court', 'townhall', 'vault', 'dock', 'factory', 'control', 'gate']

const README = /^readme(\.[a-z]+)?$/
const LICENSE = /^(licen[sc]e|copying|unlicense|notice)([._-][a-z0-9._-]+)?$/
const MANIFESTS = new Set([
  'package.json',
  'pyproject.toml',
  'setup.py',
  'go.mod',
  'cargo.toml',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'composer.json',
  'gemfile',
  'mix.exs',
  'pubspec.yaml',
])
const MANIFEST_ENDING = /\.(csproj|fsproj|gemspec)$/
const LOCKFILES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'go.sum',
  'cargo.lock',
  'poetry.lock',
  'uv.lock',
  'pipfile.lock',
  'gemfile.lock',
  'composer.lock',
  'mix.lock',
  'pubspec.lock',
])
const DOCKERFILE = /^(dockerfile(\..+)?|.+\.dockerfile)$/i
const COMPOSE = /^(docker-)?compose(\..+)?\.ya?ml$/
const CI_FILES = new Set(['.gitlab-ci.yml', 'jenkinsfile', '.travis.yml', 'azure-pipelines.yml', 'bitbucket-pipelines.yml'])
const CONFIG =
  /^(tsconfig(\..+)?\.json|jsconfig\.json|.+\.config([.-][a-z0-9-]+)?\.(js|cjs|mjs|ts|cts|mts|json)|\.[a-z]+rc(\.[a-z]+)?|\.editorconfig|setup\.cfg|tox\.ini|pytest\.ini|mypy\.ini|ruff\.toml|\.env\.example|pnpm-workspace\.yaml|netlify\.toml|vercel\.json|\.pre-commit-config\.yaml|\.readthedocs\.ya?ml|(turbo|nx|lerna|biome|deno)\.jsonc?)$/
// main.py, main.go, Main.java, __main__.py, manage.py, and Program.cs (only in .NET: elsewhere "program" is just a word)
const ENTRY = /^((main|__main__|manage)\.(ts|tsx|js|jsx|mjs|py|go|rs|java|kt|c|cc|cpp|cs|rb|php|swift|dart|zig|hs|nim|cr|gleam)|program\.(cs|fs|vb))$/
// What a package hands to the outside world: index.js at its top or in src/, or src/lib.rs. Only at the top of a project.
const PACKAGE_ENTRY = /^(index\.(js|jsx|mjs|cjs|ts|tsx|mts)|lib\.rs|cli\.(js|mjs|ts|py))$/
// Languages where main.* is where the program starts however deep it is: cmd/server/main.go, src/main/java/com/shop/Main.java.
const DEEP_ENTRY = /\.(go|java|kt|cs|fs|vb)$/
// A main.js inside an example, a test fixture or a scripts folder starts something else, not the project.
const NOT_THE_REAL_ENTRY = new Set([
  'e2e',
  'testdata',
  '__mocks__',
  '__e2e__',
  'cypress',
  'testing',
  'playgrounds',
  'starters',
  'boilerplate',
  'docs',
  'doc',
  'documentation',
  'website',
  'scripts',
  'script',
  'tools',
  'tool',
  'tooling',
  'hack',
  'ci',
  'bench',
  'benches',
  'benchmark',
  'benchmarks',
  'third_party',
  'third-party',
  'thirdparty',
  'vendored',
  'test',
  'tests',
  '__tests__',
  'spec',
  'specs',
  'fixtures',
  '__fixtures__',
  'examples',
  'example',
  'playground',
  'demo',
  'demos',
  'sample',
  'samples',
  'templates',
  'template',
  'node_modules',
  'bower_components',
  'vendor',
  'dist',
  'build',
])

/** True for package.json, go.mod, Cargo.toml and the like. */
export function isManifest(fileName: string): boolean {
  const name = fileName.toLowerCase()
  return MANIFESTS.has(name) || MANIFEST_ENDING.test(name)
}

/** True for license.go, readme.ts and dockerfile.js: code that deals with such a file, and not the file itself. */
function isCodeAbout(fileName: string): boolean {
  const language = languageOf(fileName)
  return isProgrammingLanguage(language) && language.name !== 'HTML'
}

/** True for every Dockerfile. "Dockerfile.go" is one, for a Go service, but "dockerfile.js" is not. */
export function isDockerfile(fileName: string): boolean {
  return DOCKERFILE.test(fileName) && (fileName.startsWith('Dockerfile') || !isCodeAbout(fileName))
}

/** The project a file belongs to: the nearest folder above it that is the top of a project. */
export function projectOf(path: string, projectRoots: ReadonlySet<string>): string {
  for (let at = path.slice(0, Math.max(path.lastIndexOf('/'), 0)); at !== ''; at = at.slice(0, Math.max(at.lastIndexOf('/'), 0))) {
    if (projectRoots.has(at)) return at
  }
  return ''
}

/** How many folders below the top of its project a file is. The source folder itself does not count: src/main.ts is at the top. */
function foldersBelow(path: string, project: string): number {
  const folders = path.slice(project === '' ? 0 : project.length + 1).split('/').slice(0, -1)
  return folders[0] === 'src' ? folders.length - 1 : folders.length
}

/** True when main.* at this path starts the project, and not a demo, a script or one feature deep inside it. */
function startsProject(path: string, project: string): boolean {
  const folders = path.slice(project === '' ? 0 : project.length + 1).toLowerCase().split('/').slice(0, -1)
  if (folders.some((folder) => NOT_THE_REAL_ENTRY.has(folder) || folder.startsWith('template-') || folder.startsWith('.'))) return false
  return DEEP_ENTRY.test(path.toLowerCase()) || foldersBelow(path, project) <= 1
}

/**
 * Which landmark a file is, or null for an ordinary file.
 * `projectRoots` holds the folders that count as the top of a project: ""
 * for the repo itself, plus the path of every sector.
 */
export function landmarkOf(path: string, projectRoots: ReadonlySet<string>): LandmarkKind | null {
  const slash = path.lastIndexOf('/')
  const folder = slash === -1 ? '' : path.slice(0, slash)
  const fileName = path.slice(slash + 1)
  const name = fileName.toLowerCase()

  // These can be anywhere.
  if (isDockerfile(fileName) || COMPOSE.test(name)) return 'dock'
  if (CI_FILES.has(name)) return 'factory'
  if (/\.ya?ml$/.test(name) && (folder.endsWith('.github/workflows') || folder.endsWith('.circleci'))) return 'factory'
  if (ENTRY.test(name) && startsProject(path, projectOf(path, projectRoots))) return 'gate'

  // A package's index file is its way in, when it sits at the top of the project or in its src folder.
  if (PACKAGE_ENTRY.test(name)) {
    const above = folder.endsWith('/src') ? folder.slice(0, -4) : folder === 'src' ? '' : folder
    return projectRoots.has(above) ? 'gate' : null
  }

  // The rest only count at the top of the repo or of a sector.
  if (!projectRoots.has(folder)) return null
  if (README.test(name) && !isCodeAbout(name)) return 'library'
  if (LICENSE.test(name) && !isCodeAbout(name)) return 'court'
  if (LOCKFILES.has(name)) return 'vault'
  if (MANIFESTS.has(name) || MANIFEST_ENDING.test(name)) return 'townhall'
  if (CONFIG.test(name)) return 'control'
  return null
}

/** The best-known names for each landmark, best first. A project keeps only its best match. */
const FIRST_CHOICE: Record<LandmarkKind, RegExp[]> = {
  library: [/^readme\.md$/, /^readme$/],
  court: [/^licen[sc]e$/, /^licen[sc]e\.(md|txt)$/],
  townhall: [/^package\.json$/, /^(pyproject\.toml|go\.mod|cargo\.toml)$/],
  vault: [],
  dock: [/^dockerfile$/, /^(docker-)?compose\.ya?ml$/],
  factory: [/^(ci|main|build|test|tests)\.ya?ml$/],
  control: [/^(vite|webpack|next|nuxt|rollup|astro|svelte)\.config\./, /\.config\./, /^tsconfig\.json$/, /^(setup\.cfg|tox\.ini)$/],
  gate: [/^(main|__main__)\./, /^(manage|program)\./, /^index\./],
}

/**
 * How good a match a file is for its landmark: lower is better. When a project
 * has several files for one landmark (three config files, five workflows), the
 * best one gets the building and the rest are drawn as ordinary files.
 * `project` is the top folder of the project the file belongs to.
 */
export function landmarkRank(kind: LandmarkKind, path: string, project = ''): number {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  const choices = FIRST_CHOICE[kind]
  const choice = choices.findIndex((pattern) => pattern.test(name))
  const depth = path.split('/').length
  // Where a program starts is at the top of its source, whatever it is called: src/index.ts comes before src/cli/main.ts.
  const buried = kind === 'gate' ? Math.min(foldersBelow(path, project), 9) * 1_000_000 : 0
  // First by how well known the name is, then nearest the top of the project, then the shortest name.
  return buried + (choice === -1 ? choices.length : choice) * 10_000 + depth * 100 + Math.min(name.length, 99)
}
