import { describe, expect, it } from 'vitest'
import { LANDMARK_KINDS, landmarkOf, landmarkRank, LANDMARKS } from '../src/city/landmarks.ts'

const roots = new Set(['', 'packages/core'])
const landmark = (path: string) => landmarkOf(path, roots)

describe('landmarkOf', () => {
  it.each([
    ['README.md', 'library'],
    ['readme', 'library'],
    ['packages/core/README.rst', 'library'],
    ['LICENSE', 'court'],
    ['LICENCE.txt', 'court'], // the British spelling is a real file name too
    ['LICENSE-MIT', 'court'],
    ['COPYING', 'court'],
    ['package.json', 'townhall'],
    ['packages/core/Cargo.toml', 'townhall'],
    ['go.mod', 'townhall'],
    ['App.csproj', 'townhall'],
    ['package-lock.json', 'vault'],
    ['yarn.lock', 'vault'],
    ['packages/core/Cargo.lock', 'vault'],
    ['tsconfig.json', 'control'],
    ['tsconfig.build.json', 'control'],
    ['vite.config.ts', 'control'],
    ['.eslintrc.cjs', 'control'],
    ['.editorconfig', 'control'],
    ['vitest.config.e2e.ts', 'control'],
    ['pnpm-workspace.yaml', 'control'],
    ['.oxfmtrc.json', 'control'],
    ['netlify.toml', 'control'],
    ['.pre-commit-config.yaml', 'control'],
    ['LICENSE_APACHE', 'court'],
    ['index.js', 'gate'], // a package's way in
    ['packages/core/src/index.ts', 'gate'],
    ['packages/core/src/lib.rs', 'gate'],
  ])('%s is a %s at the top of a project', (path, kind) => {
    expect(landmark(path)).toBe(kind)
  })

  it('only counts those at the top of the repo or of a sector', () => {
    expect(landmark('docs/README.md')).toBeNull()
    expect(landmark('playground/css/package.json')).toBeNull()
    expect(landmark('playground/css/vite.config.js')).toBeNull()
    expect(landmark('src/licenses/LICENSE')).toBeNull()
  })

  it.each([
    ['Dockerfile', 'dock'],
    ['services/api/Dockerfile.dev', 'dock'],
    ['services/api/Dockerfile.go', 'dock'], // the image of a Go service
    ['images/web.dockerfile', 'dock'],
    ['deploy/docker-compose.prod.yml', 'dock'],
    ['compose.yaml', 'dock'],
    ['.github/workflows/ci.yml', 'factory'],
    ['.gitlab-ci.yml', 'factory'],
    ['.circleci/config.yml', 'factory'],
    ['Jenkinsfile', 'factory'],
    ['src/main.ts', 'gate'],
    ['cmd/server/main.go', 'gate'],
    ['app/__main__.py', 'gate'],
    ['src/Main.java', 'gate'],
    ['manage.py', 'gate'],
  ])('%s is a %s wherever it is', (path, kind) => {
    expect(landmark(path)).toBe(kind)
  })

  it('leaves ordinary files alone', () => {
    expect(landmark('src/App.tsx')).toBeNull()
    expect(landmark('src/components/index.ts')).toBeNull()
    expect(landmark('compiler/src/entrypoint/program.rs')).toBeNull() // "program" is only an entry point in .NET
    expect(landmark('.github/dependabot.yml')).toBeNull()
    expect(landmark('tests/fixtures/main.py')).toBeNull() // not the real way in
    expect(landmark('src/maintenance.ts')).toBeNull()
    expect(landmark('CHANGELOG.md')).toBeNull()
  })

  it.each(['license.go', 'notice.tsx', 'readme.ts', 'src/languages/dockerfile.js'])('does not take %s for the file it is about', (path) => {
    expect(landmark(path)).toBeNull()
  })

  it.each([
    'scripts/main.py',
    'tools/gen/main.go',
    'docs/main.ts',
    '.github/scripts/main.js',
    'benchmarks/main.rs',
    'src/features/chat/main.ts', // one feature deep inside the program
  ])('does not take %s for the way in', (path) => {
    expect(landmark(path)).toBeNull()
  })

  it('takes a main file at the top of the source over a better-known name further down', () => {
    const best = (paths: string[], project = '') => [...paths].sort((a, b) => landmarkRank('gate', a, project) - landmarkRank('gate', b, project))[0]
    expect(best(['src/cli/main.ts', 'src/index.ts'])).toBe('src/index.ts')
    expect(best(['packages/core/cli/main.ts', 'packages/core/src/index.ts'], 'packages/core')).toBe('packages/core/src/index.ts')
  })

  it('ranks the best-known name first, then the one nearest the top', () => {
    const best = (kind: Parameters<typeof landmarkRank>[0], paths: string[]) =>
      [...paths].sort((a, b) => landmarkRank(kind, a) - landmarkRank(kind, b))[0]
    // The build tool's config is the main one, then any other *.config.*, then tsconfig.
    expect(best('control', ['.prettierrc', 'tsconfig.json', 'vite.config.ts'])).toBe('vite.config.ts')
    expect(best('control', ['.prettierrc', 'tsconfig.json'])).toBe('tsconfig.json')
    expect(best('library', ['README.fr.md', 'README.md'])).toBe('README.md')
    expect(best('court', ['LICENSE-MIT', 'LICENSE'])).toBe('LICENSE')
    expect(best('gate', ['src/cli/main.ts', 'src/main.ts'])).toBe('src/main.ts')
  })

  it('has a name and a reason for every landmark', () => {
    for (const kind of LANDMARK_KINDS) {
      expect(LANDMARKS[kind].label).not.toBe('')
      expect(LANDMARKS[kind].why.endsWith('.')).toBe(true)
      expect(LANDMARKS[kind].tall).toBeGreaterThan(0.5)
    }
    expect(LANDMARK_KINDS).toHaveLength(Object.keys(LANDMARKS).length)
  })
})
