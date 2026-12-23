/**
 * Finds the separate projects inside a repo: its services, apps and packages.
 * Each one becomes a "sector" of the city, with its own border and name sign.
 *
 * A project is a folder with its own manifest: the file that names it and
 * lists what it depends on (package.json, go.mod, Cargo.toml, a Dockerfile
 * and so on). Folders directly inside a top-level `services/`, `apps/`,
 * `packages/`, `libs/`, `crates/` or `cmd/` count too, manifest or not.
 *
 * Three things keep the list honest:
 *   - the repo's own root is never a sector: a repo with one project has none
 *   - example apps, templates and test fixtures are not sectors, however many
 *     manifests they contain
 *   - a project that holds two or more projects is a workspace, so the
 *     projects inside it are the sectors (react's `compiler/` works this way)
 */

export type SectorKind = 'service' | 'app' | 'package'

export type SectorInfo = {
  path: string // "packages/vite"
  name: string // "vite"
  kind: SectorKind
  /** The file that makes it a project, or null if only its place in the repo does. */
  manifest: string | null
}

export const SECTOR_KINDS: Record<SectorKind, { one: string; many: string }> = {
  service: { one: 'Service', many: 'services' },
  app: { one: 'App', many: 'apps' },
  package: { one: 'Package', many: 'packages' },
}

// In rough order of how much each says about the project.
const MANIFESTS = [
  'package.json',
  'pyproject.toml',
  'go.mod',
  'Cargo.toml',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'composer.json',
  'Gemfile',
  'mix.exs',
  'pubspec.yaml',
  'setup.py',
  'Dockerfile',
]
const MANIFEST_ENDING = /\.(csproj|fsproj|gemspec)$/

/** Folders whose children are projects by convention, and what kind. */
const CONTAINERS: Record<string, SectorKind> = {
  services: 'service',
  apps: 'app',
  cmd: 'app',
  packages: 'package',
  libs: 'package',
  crates: 'package',
}

/** Nothing inside these is a real project: it is test data, an example, or somebody else's code. */
const NOT_PROJECTS = new Set([
  'examples',
  'example',
  'playground',
  'playgrounds',
  'fixtures',
  '__fixtures__',
  'templates',
  'template',
  'demo',
  'demos',
  'samples',
  'sample',
  'starters',
  'boilerplate',
  'test',
  'tests',
  '__tests__',
  'testing',
  'spec',
  'specs',
  'e2e',
  '__e2e__',
  'cypress',
  'testdata',
  '__mocks__',
  'node_modules',
  'bower_components',
  'vendor',
  'vendored',
  'third_party',
  'third-party',
  'thirdparty',
  'dist',
  'build',
  'scripts',
  '.github',
  // A docs site has a package.json, but it is documentation, not a product.
  'docs',
  'doc',
  'documentation',
  'website',
  // A folder that only holds the Dockerfile is not the service itself.
  'docker',
  '.devcontainer',
])

function isExcluded(folder: string): boolean {
  const parts = folder.split('/')
  return parts.some((part, index) => {
    const lower = part.toLowerCase()
    if (!NOT_PROJECTS.has(lower) && !lower.startsWith('template-')) return false
    // `apps/playground` is an app that happens to be called playground.
    const isNamedProject = index === parts.length - 1 && index > 0 && Object.hasOwn(CONTAINERS, parts[index - 1].toLowerCase())
    return !isNamedProject
  })
}

export function findSectors(paths: string[]): SectorInfo[] {
  // Every folder that could be a project, with the manifest that says so.
  const candidates = new Map<string, string | null>()
  const withDockerfile = new Set<string>()
  const rank = (manifest: string | null) => {
    const position = manifest === null ? -1 : MANIFESTS.indexOf(manifest)
    return position === -1 ? MANIFESTS.length : position
  }

  for (const path of paths) {
    const parts = path.split('/')
    const name = parts[parts.length - 1]
    const folder = parts.slice(0, -1).join('/')

    // Directly inside a top-level container folder: `services/billing/...`
    if (parts.length >= 3 && Object.hasOwn(CONTAINERS, parts[0].toLowerCase())) {
      const child = `${parts[0]}/${parts[1]}`
      if (!candidates.has(child) && !isExcluded(child)) candidates.set(child, null)
    }

    if (folder === '' || !(MANIFESTS.includes(name) || MANIFEST_ENDING.test(name))) continue
    if (isExcluded(folder)) continue
    // A Dockerfile kept in `src` belongs to the project above it.
    if (name === 'Dockerfile' && parts[parts.length - 2].toLowerCase() === 'src') continue
    if (name === 'Dockerfile') withDockerfile.add(folder)
    const known = candidates.get(folder)
    if (known === undefined || rank(name) < rank(known)) candidates.set(folder, name)
  }

  const all = [...candidates.keys()].sort()
  const inside = (outer: string, folders: string[]) => folders.filter((folder) => folder.startsWith(`${outer}/`))

  /** The outermost projects among `folders`, looking inside any that are workspaces. */
  const resolve = (folders: string[]): string[] => {
    const found: string[] = []
    const outermost = folders.filter((folder) => !folders.some((other) => folder.startsWith(`${other}/`)))
    for (const folder of outermost) {
      const nested = inside(folder, folders)
      // `packages/foo` is one package, whatever is nested inside it.
      const parts = folder.split('/')
      const named = parts.length >= 2 && Object.hasOwn(CONTAINERS, parts[parts.length - 2].toLowerCase())
      const projects = nested.length >= 2 && !named ? resolve(nested) : []
      if (projects.length >= 2) found.push(...projects)
      else found.push(folder)
    }
    return found
  }

  return resolve(all).map((path) => {
    const parts = path.split('/')
    const lower = parts.map((part) => part.toLowerCase())
    let kind: SectorKind = 'package'
    if (lower.includes('services') || withDockerfile.has(path)) kind = 'service'
    else if (lower.includes('apps') || lower.includes('cmd')) kind = 'app'
    return { path, name: parts[parts.length - 1], kind, manifest: candidates.get(path) ?? null }
  })
}
