import { describe, expect, it } from 'vitest'
import { kindOf } from '../src/city/fileKinds.ts'
import { landmarkOf } from '../src/city/landmarks.ts'
import { findSectors } from '../src/city/sectors.ts'

const sectorsOf = (paths: string[]) => findSectors(paths).map((sector) => `${sector.path}:${sector.kind}`).sort()

describe('findSectors', () => {
  it('finds nothing in a single project: the repo itself is never a sector', () => {
    expect(sectorsOf(['package.json', 'src/index.ts', 'src/utils/date.ts', 'tests/a.test.ts'])).toEqual([])
  })

  it('treats a folder with its own manifest as a package', () => {
    const sectors = findSectors(['package.json', 'packages/core/package.json', 'packages/core/src/index.ts', 'packages/cli/Cargo.toml'])
    expect(sectors.map((sector) => sector.path).sort()).toEqual(['packages/cli', 'packages/core'])
    expect(sectors.find((sector) => sector.path === 'packages/core')).toMatchObject({ name: 'core', kind: 'package', manifest: 'package.json' })
  })

  it('counts every folder in services/, apps/ and packages/, even with no manifest', () => {
    expect(sectorsOf(['services/auth/handler.py', 'services/billing/main.go', 'apps/admin/index.html', 'packages/ui/Button.tsx'])).toEqual([
      'apps/admin:app',
      'packages/ui:package',
      'services/auth:service',
      'services/billing:service',
    ])
  })

  it('calls a folder with a Dockerfile a service', () => {
    expect(sectorsOf(['api/Dockerfile', 'api/pyproject.toml', 'api/app.py', 'web/package.json', 'web/src/main.ts'])).toEqual([
      'api:service',
      'web:package',
    ])
  })

  it('leaves out examples, fixtures, templates and vendored code', () => {
    expect(
      sectorsOf([
        'packages/core/package.json',
        'examples/todo/package.json',
        'playground/css/package.json',
        'packages/core/tests/fixtures/app/package.json',
        'node_modules/react/package.json',
        'templates/template-vue/package.json',
        'starters/blog/package.json',
        'cypress/package.json',
        'third-party/zlib/package.json',
      ]),
    ).toEqual(['packages/core:package'])
  })

  it.each([
    'boilerplate', 'demo', 'demos', 'example', 'examples', 'playground', 'playgrounds', 'sample', 'samples', 'starters',
    '__e2e__', '__fixtures__', '__mocks__', '__tests__', 'cypress', 'e2e', 'fixtures', 'spec', 'specs', 'test', 'testdata', 'testing', 'tests',
    'bower_components', 'node_modules', 'third-party', 'third_party', 'thirdparty', 'vendor', 'vendored',
    'doc', 'docs', 'documentation',
  ])('agrees with the rest of the city that %s is not a project of its own', (folder) => {
    const paths = [`${folder}/thing/package.json`, `${folder}/thing/README.md`, 'packages/core/package.json']
    expect(kindOf(`${folder}/thing/notes.md`)).not.toBe('code')
    expect(sectorsOf(paths)).toEqual(['packages/core:package'])
    expect(landmarkOf(`${folder}/main.ts`, new Set(['']))).toBeNull()
  })

  it('looks inside a workspace for the real projects', () => {
    // "compiler" has its own package.json, but so do two folders inside it: those are the sectors.
    expect(
      sectorsOf([
        'compiler/package.json',
        'compiler/packages/babel-plugin/package.json',
        'compiler/packages/babel-plugin/src/index.ts',
        'compiler/packages/runtime/package.json',
      ]),
    ).toEqual(['compiler/packages/babel-plugin:package', 'compiler/packages/runtime:package'])
  })

  it('does not mistake a docs site or a lone Dockerfile for a product', () => {
    expect(
      sectorsOf([
        'packages/core/package.json',
        'packages/cli/package.json',
        'docs/package.json', // the docs site
        'website/package.json',
        'docker/Dockerfile',
        '.devcontainer/Dockerfile',
        'src/Dockerfile', // belongs to the project above it
        'src/main.py',
      ]),
    ).toEqual(['packages/cli:package', 'packages/core:package'])
  })
})
