import { describe, expect, it } from 'vitest'
import { findStarterFolders, folderKind, kindOf } from '../src/city/fileKinds.ts'
import { isHidden, sameFilter } from '../src/city/filter.ts'
import type { Building } from '../src/city/layout.ts'

describe('kindOf', () => {
  it.each([
    'src/App.tsx',
    'src/services/date.ts',
    'main.go',
    'src/history.ts', // a "history" file with a code extension is code, not a changelog
    'src/license.js',
    'src/Contest.java', // ends in "test" but not as a separate word
    'src/latest.js',
    'requirements.txt',
    'src/contest.js',
    'src/languages/dockerfile.js', // about Dockerfiles, and not one itself
  ])('%s is code', (path) => {
    expect(kindOf(path)).toBe('code')
  })

  it.each([
    'tests/cart.test.ts',
    'src/__tests__/App.js',
    'src/utils/date.spec.ts',
    'pkg/server/handler_test.go',
    'app/test_models.py',
    'spec/models/user_spec.rb',
    'src/test/java/com/shop/CartTest.java',
    'src/Shop.Tests/CartTests.cs',
    'types/index.test-d.ts',
    'conftest.py',
    'test.js',
    'pkg/tests.py',
    'src/parser_tests.rs',
    'spec.js',
    'tests/README.md', // anything in a test folder counts as tests
  ])('%s is a test', (path) => {
    expect(kindOf(path)).toBe('test')
  })

  it.each([
    'README.md',
    'LICENSE',
    'LICENSE-MIT',
    'CHANGES.rst',
    'CHANGELOG',
    'CONTRIBUTING.md',
    'docs/setup.md',
    'docs/_static/notes.txt', // prose in a docs folder counts as docs
    'guide/intro.mdx',
  ])('%s is documentation', (path) => {
    expect(kindOf(path)).toBe('docs')
  })

  it.each([
    'package-lock.json',
    'yarn.lock',
    'pnpm-lock.yaml',
    'Cargo.lock',
    'go.sum',
    'dist/app.js',
    'public/vendor/jquery.js',
    'static/app.min.js',
    'static/app.js.map',
    'src/__tests__/__snapshots__/App.test.js.snap', // generated wins over test
    'api/user.pb.go',
    'vendor/README.md', // generated wins over docs
  ])('%s is generated', (path) => {
    expect(kindOf(path)).toBe('generated')
  })

  it.each(['src/styles/theme.ts', 'src/App.css', 'app/assets/stylesheets/site.scss', 'themes/dark.json'])('%s is a style', (path) => {
    expect(kindOf(path)).toBe('style')
  })

  it.each([
    'packages/scheduler/src/Scheduler-test.js', // a dash before "test" counts too
    'cypress/login.cy.ts',
    'app/checkout.e2e.ts',
    'packages/react-dom/test-utils.js', // helpers for tests are part of the tests
    'src/server/FizzTestUtils.js',
    'playground/vitestSetup.ts',
  ])('%s is a test', (path) => {
    expect(kindOf(path)).toBe('test')
  })

  it.each([
    ['.github/workflows/build_and_test.yml', 'tool'], // it runs the tests, it is not one
    ['scripts/ci/test_print_warnings.sh', 'tool'],
    ['docs/conf.py', 'code'], // the code that builds the docs site is still code
    ['docs/Makefile', 'tool'],
    ['docs/guide/intro.md', 'docs'],
    ['features/css/main.js', 'code'], // a folder called "css" does not make its scripts stylesheets
    ['features/css/main.css', 'style'],
    ['packages/mcp/src/tools/search.ts', 'code'], // src/tools is the product's own code
    ['tools/release.ts', 'tool'],
    ['flow-typed/npm/jest.js', 'generated'],
    ['pkg/api/zz_generated.deepcopy.go', 'generated'],
    ['dist/app.wasm', 'generated'],
    ['downloads/release.zip', 'generated'], // archives and binaries are stored, not put on show
    ['LICENSE_APACHE', 'docs'],
    ['UNLICENSE', 'docs'],
    ['src/license.ts', 'code'],
    ['services/api/Dockerfile', 'tool'],
  ])('%s is %s', (path, kind) => {
    expect(kindOf(path)).toBe(kind)
  })

  it.each([
    'examples/todo/src/App.tsx',
    'examples/todo/package.json', // everything in an example app is part of the show
    'playground/css/main.css',
    'packages/create-vite/template-vue/src/main.ts',
    'demo/index.html',
    'samples/quickstart/README.md',
  ])('%s is an example', (path) => {
    expect(kindOf(path)).toBe('example')
  })

  it.each([
    ['playground/css/__tests__/css.spec.ts', 'test'], // a test is a test, even for an example
    ['examples/todo/public/logo.png', 'asset'],
    ['apps/playground/src/App.tsx', 'code'], // an app that happens to be called playground is a product
  ])('%s is %s, not an example', (path, kind) => {
    expect(kindOf(path)).toBe(kind)
  })

  it.each([
    'package.json',
    'packages/core/tsconfig.json',
    'vite.config.ts',
    '.gitignore',
    '.eslintrc.cjs',
    'config/database.yml',
    'config/routes.rb', // anything in a config folder
    'deploy/values.yaml',
    'pyproject.toml',
    'go.mod',
  ])('%s is config', (path) => {
    expect(kindOf(path)).toBe('config')
  })

  it.each(['src/utils/date.ts', 'lib/helpers/string.rb', 'pkg/util/retry.go'])('%s is a utility', (path) => {
    expect(kindOf(path)).toBe('util')
  })

  it.each(['scripts/release.js', 'deploy.sh', 'Makefile', '.github/workflows/ci.yml', 'tools/codegen/main.go', 'bin/setup'])(
    '%s is tooling',
    (path) => {
      expect(kindOf(path)).toBe('tool')
    },
  )

  it.each([
    'public/logo.svg',
    'docs/images/diagram.png', // a picture is a picture, wherever it is kept
    'tests/fixtures/screenshot.jpg',
    'assets/fonts/Inter.woff2',
    'media/intro.mp4',
  ])('%s is an asset', (path) => {
    expect(kindOf(path)).toBe('asset')
  })
})

describe('folderKind', () => {
  it('knows the folders every repo has by their names', () => {
    expect(folderKind('tests')).toBe('test')
    expect(folderKind('__tests__')).toBe('test')
    expect(folderKind('docs')).toBe('docs')
    expect(folderKind('styles')).toBe('style')
    expect(folderKind('scripts')).toBe('tool')
    expect(folderKind('src/utils')).toBe('util') // a merged chain of folders counts if any part matches
    expect(folderKind('components')).toBeNull()
    expect(folderKind('dist')).toBeNull()
  })
})

describe('the legend filter', () => {
  const building = { language: { name: 'TypeScript', color: '#000' }, kind: 'test', sector: 2, landmark: 'gate' } as Building

  it('hides nothing when it is off', () => {
    expect(isHidden(building, null)).toBe(false)
  })

  it('hides other languages or other kinds', () => {
    expect(isHidden(building, { by: 'language', name: 'TypeScript' })).toBe(false)
    expect(isHidden(building, { by: 'language', name: 'Python' })).toBe(true)
    // A landmark is lit by its own entry in the legend, not by the kind of file underneath.
    expect(isHidden(building, { by: 'kind', kind: 'test' })).toBe(true)
    expect(isHidden({ ...building, landmark: null }, { by: 'kind', kind: 'test' })).toBe(false)
    expect(isHidden(building, { by: 'kind', kind: 'docs' })).toBe(true)
  })

  it('hides other sectors and other landmarks', () => {
    expect(isHidden(building, { by: 'sector', sector: 2 })).toBe(false)
    expect(isHidden(building, { by: 'sector', sector: 0 })).toBe(true)
    expect(isHidden(building, { by: 'landmark', landmark: 'gate' })).toBe(false)
    expect(isHidden(building, { by: 'landmark', landmark: 'library' })).toBe(true)
  })

  it('knows when two filters are the same, so a second click switches it off', () => {
    expect(sameFilter({ by: 'kind', kind: 'test' }, { by: 'kind', kind: 'test' })).toBe(true)
    expect(sameFilter({ by: 'kind', kind: 'test' }, { by: 'kind', kind: 'docs' })).toBe(false)
    expect(sameFilter({ by: 'language', name: 'Go' }, { by: 'language', name: 'Go' })).toBe(true)
    expect(sameFilter({ by: 'language', name: 'Go' }, { by: 'kind', kind: 'test' })).toBe(false)
    expect(sameFilter(null, null)).toBe(true)
    expect(sameFilter(null, { by: 'kind', kind: 'test' })).toBe(false)
    expect(sameFilter({ by: 'sector', sector: 1 }, { by: 'sector', sector: 1 })).toBe(true)
    expect(sameFilter({ by: 'sector', sector: 1 }, { by: 'sector', sector: 2 })).toBe(false)
    expect(sameFilter({ by: 'landmark', landmark: 'vault' }, { by: 'landmark', landmark: 'vault' })).toBe(true)
    expect(sameFilter({ by: 'landmark', landmark: 'vault' }, { by: 'sector', sector: 1 })).toBe(false)
  })
})

describe('folders whose name has two meanings', () => {
  const starters = findStarterFolders(['templates/vue/package.json', 'templates/vue/src/main.ts', 'app/templates/home.html', 'app/views.py'])

  it('shows a folder of starter projects as examples', () => {
    expect(kindOf('templates/vue/src/main.ts', starters)).toBe('example')
    expect(kindOf('packages/create-app/templates/basic/index.js')).toBe('example')
    expect(kindOf('packages/create-vite/template-vue/src/main.ts')).toBe('example')
  })

  it('shows the templates of the product as part of the product', () => {
    expect(kindOf('app/templates/home.html', starters)).toBe('code')
    expect(kindOf('src/templates/email.ts', starters)).toBe('code')
  })

  it('shows code in a settings folder as code, and data in it as config', () => {
    expect(kindOf('src/pages/settings/Profile.tsx')).toBe('code')
    expect(kindOf('src/settings/index.ts')).toBe('code')
    expect(kindOf('src/config/loader.ts')).toBe('code')
    expect(kindOf('deploy/conf/app.ini')).toBe('config')
    expect(kindOf('src/settings/defaults.yaml')).toBe('config')
    expect(kindOf('config/routes.rb')).toBe('config')
    expect(kindOf('apps/web/config/routes.rb')).toBe('config')
  })
})
