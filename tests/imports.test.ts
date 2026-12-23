import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildCity } from '../src/city/buildCity.ts'
import { countTodos } from '../src/imports/todos.ts'
import { needsAnImporter } from '../src/imports/unused.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import { extractImports, importLanguageOf } from '../src/imports/extract.ts'
import { fetchImports } from '../src/imports/fetchImports.ts'
import { buildImportGraph, HUB_MIN_IMPORTERS, tripsOf } from '../src/imports/graph.ts'
import { findImports, manifestFiles, MAX_READ_BYTES, readableFiles } from '../src/imports/importData.ts'
import { createResolver } from '../src/imports/resolve.ts'
import type { FileEntry, RepoData } from '../src/types.ts'

describe('importLanguageOf', () => {
  it('knows the languages whose imports are read', () => {
    expect(importLanguageOf('src/App.tsx')).toBe('js')
    expect(importLanguageOf('lib/index.mjs')).toBe('js')
    expect(importLanguageOf('app/models.py')).toBe('python')
    expect(importLanguageOf('cmd/main.go')).toBe('go')
    expect(importLanguageOf('styles/site.scss')).toBe('css')
  })

  it('says no to everything else, and to minified bundles', () => {
    expect(importLanguageOf('README.md')).toBeNull()
    expect(importLanguageOf('src/main.rs')).toBeNull()
    expect(importLanguageOf('Dockerfile')).toBeNull()
    expect(importLanguageOf('.eslintrc')).toBeNull()
    expect(importLanguageOf('dist/app.min.js')).toBeNull()
  })
})

describe('extractImports', () => {
  it('finds every way JavaScript and TypeScript import', () => {
    const text = `
      import React from 'react'
      import { a,
        b } from "./utils"
      import type { Thing } from '../types.ts'
      import './side-effect.css'
      export * from './reexport'
      export { one } from "./one"
      const lazy = () => import('./lazy')
      const fs = require('node:fs')
      const important = 'not an import'
    `
    expect(extractImports('src/a.ts', text).sort()).toEqual(
      ['../types.ts', './lazy', './one', './reexport', './side-effect.css', './utils', 'node:fs', 'react'].sort(),
    )
  })

  it('lists each import once', () => {
    expect(extractImports('a.js', "import a from './x'\nimport b from './x'")).toEqual(['./x'])
  })

  it('reads Python imports, keeping the name that might be a module', () => {
    const text = `
import os, app.db as database
from app.models import (
    Order,
    Product as P,
)
from . import helpers
from ..core import *
from .tokens import sign  # comment
    `
    expect(extractImports('app/routes/orders.py', text).sort()).toEqual(
      ['..core', '.tokens|sign', '.|helpers', 'app.db', 'app.models|Order', 'app.models|Product', 'os'].sort(),
    )
  })

  it('reads an import that has comments between its names', () => {
    expect(extractImports('a.py', "from . import (  # noqa: F401 (all of them)\n    orders,  # don't sort\n    tax,\n)\n")).toEqual(['.|orders', '.|tax'])
    expect(extractImports('a.ts', "import {\n  a, // don't (ever) sort\n  /* it's b */ b,\n} from './x'\nimport c from './c'")).toEqual(['./x', './c'])
    expect(extractImports('a.go', 'import (\n\t"a/b" // first (of two)\n\t"c/d"\n)\n')).toEqual(['a/b', 'c/d'])
  })

  it('reads files from Windows, which end their lines with two characters', () => {
    expect(extractImports('a.py', 'from .a import b\r\nimport c.d\r\nfrom .e import (\r\n  f,\r\n)\r\n')).toEqual(['.a|b', 'c.d', '.e|f'])
    expect(extractImports('a.go', 'import (\r\n\t"a/b"\r\n)\r\n')).toEqual(['a/b'])
  })

  it('reads Go imports, alone and in a block', () => {
    const text = `
package main

import "fmt"
import alias "example.com/shop/internal/db"

import (
	"net/http"
	_ "example.com/shop/internal/metrics"
)
`
    expect(extractImports('main.go', text).sort()).toEqual(['example.com/shop/internal/db', 'example.com/shop/internal/metrics', 'fmt', 'net/http'])
  })

  it('reads CSS and Sass imports', () => {
    const text = `@import "./theme.css";\n@import url(base.css);\n@use 'mixins';\n@import url("https://fonts.example/x.css");`
    expect(extractImports('styles/site.scss', text).sort()).toEqual(['./theme.css', 'base.css', 'https://fonts.example/x.css', 'mixins'])
  })

  it('reads every file name of a Sass or Less import', () => {
    expect(extractImports('a.scss', "@import 'base', \"theme\",\n  'grid';\n@use 'mixins' with ($gap: 'wide');").sort()).toEqual(['base', 'grid', 'mixins', 'theme'])
    expect(extractImports('a.less', '@import (reference, optional) "colors.less";')).toEqual(['colors.less'])
  })

  it('reads a dynamic import with a note to the bundler in it', () => {
    expect(extractImports('a.js', "const a = import(/* webpackChunkName: \"a\" */ './a')\nconst b = import(\n  /* @vite-ignore */ /* one more */\n  './b'\n)")).toEqual(['./a', './b'])
  })

  it('does not take the pattern in a comment for the start of a longer comment', () => {
    for (const pattern of ['packages/*', './*', 'src/**/*']) {
      expect(extractImports('a.js', `// Do not import from ${pattern}\nimport a from './a'\n/** Says hello. */\nimport b from './b'`), pattern).toEqual(['./a', './b'])
    }
  })

  it('reads more than one Python import on a line', () => {
    expect(extractImports('a.py', 'import a.b; from .c import d')).toEqual(['a.b', '.c|d'])
  })

  it('reads nothing from a language it does not know', () => {
    expect(extractImports('README.md', "import x from './y'")).toEqual([])
  })
})

describe('createResolver', () => {
  const resolve = createResolver([
    'package.json',
    'apps/web/package.json',
    'apps/web/src/main.tsx',
    'apps/web/src/App.tsx',
    'apps/web/src/utils/index.ts',
    'apps/web/src/utils/date.ts',
    'apps/web/src/styles/site.scss',
    'apps/web/src/styles/_mixins.scss',
    'apps/web/src/styles/theme.css',
    'packages/ui/package.json',
    'packages/ui/src/index.ts',
    'packages/ui/src/Button.tsx',
    'services/api/app/__init__.py',
    'services/api/app/main.py',
    'services/api/app/models.py',
    'services/api/app/routes/__init__.py',
    'services/api/app/routes/orders.py',
    'services/api/tests/test_orders.py',
    'services/pay/go.mod',
    'services/pay/main.go',
    'services/pay/internal/db/db.go',
    'services/pay/internal/db/migrate.go',
    'services/pay/internal/db/db_test.go',
  ], new Map([
    ['apps/web/package.json', '{"name": "@shop/web"}'],
    ['packages/ui/package.json', '{"name": "@shop/ui", "main": "./dist/index.js"}'],
    ['services/pay/go.mod', 'module example.com/shop/pay\n\ngo 1.22\n'],
  ]))

  it('follows relative JavaScript imports to a file, with or without the extension', () => {
    expect(resolve('apps/web/src/main.tsx', './App')).toBe('apps/web/src/App.tsx')
    expect(resolve('apps/web/src/main.tsx', './App.tsx')).toBe('apps/web/src/App.tsx')
    expect(resolve('apps/web/src/utils/index.ts', './date')).toBe('apps/web/src/utils/date.ts')
    expect(resolve('apps/web/src/main.tsx', './styles/theme.css?inline')).toBe('apps/web/src/styles/theme.css')
  })

  it('opens a folder at its index file', () => {
    expect(resolve('apps/web/src/App.tsx', './utils')).toBe('apps/web/src/utils/index.ts')
  })

  it('opens the top folder of the repo at its index file', () => {
    const resolveTop = createResolver(['index.js', 'test/test.js', 'test.js'])
    expect(resolveTop('test/test.js', '..')).toBe('index.js')
    expect(resolveTop('test/test.js', '../')).toBe('index.js')
    expect(resolveTop('test.js', '.')).toBe('index.js')
    expect(resolveTop('test.js', './')).toBe('index.js')
    expect(resolveTop('test/test.js', '../..')).toBeNull()
  })

  it('reads "./date.js" as date.ts, the way TypeScript projects write it', () => {
    expect(resolve('apps/web/src/App.tsx', './utils/date.js')).toBe('apps/web/src/utils/date.ts')
  })

  it('finds a package that lives in the repo by the name in its package.json', () => {
    expect(resolve('apps/web/src/App.tsx', '@shop/ui')).toBe('packages/ui/src/index.ts')
    expect(resolve('apps/web/src/App.tsx', '@shop/ui/Button')).toBe('packages/ui/src/Button.tsx')
    // The folder is called "ui", but no package is: this is somebody else's package.
    expect(resolve('apps/web/src/App.tsx', 'ui')).toBeNull()
    expect(resolve('apps/web/src/App.tsx', '@other/ui')).toBeNull()
  })

  it('reads "@/" as the project source folder', () => {
    expect(resolve('apps/web/src/utils/date.ts', '@/App')).toBe('apps/web/src/App.tsx')
  })

  it('leaves outside packages and paths out of the repo alone', () => {
    expect(resolve('apps/web/src/App.tsx', 'react')).toBeNull()
    expect(resolve('apps/web/src/App.tsx', 'node:fs')).toBeNull()
    expect(resolve('package.json', '../../elsewhere')).toBeNull()
    expect(resolve('apps/web/src/App.tsx', './missing')).toBeNull()
  })

  it('never resolves a file to itself', () => {
    expect(resolve('apps/web/src/App.tsx', './App')).toBeNull()
    expect(resolve('packages/ui/src/index.ts', '@shop/ui')).toBeNull()
  })

  it('follows Python imports, relative and absolute', () => {
    expect(resolve('services/api/app/routes/orders.py', '..models')).toBe('services/api/app/models.py')
    expect(resolve('services/api/app/main.py', '.routes|orders')).toBe('services/api/app/routes/orders.py')
    expect(resolve('services/api/app/main.py', '.|models')).toBe('services/api/app/models.py')
    expect(resolve('services/api/tests/test_orders.py', 'app.routes.orders')).toBe('services/api/app/routes/orders.py')
    expect(resolve('services/api/tests/test_orders.py', 'os')).toBeNull()
  })

  it('falls back to the module when the imported name is not a file', () => {
    // "from app.models import Order": Order is a class in models.py, not a file of its own.
    expect(resolve('services/api/tests/test_orders.py', 'app.models|Order')).toBe('services/api/app/models.py')
    expect(resolve('services/api/tests/test_orders.py', 'app|models')).toBe('services/api/app/models.py')
    expect(resolve('services/api/app/main.py', '.|missing')).toBe('services/api/app/__init__.py')
  })

  it('follows a Go import to the file that speaks for the package', () => {
    // db.go is named after its folder, so it stands for the package. Test files never do.
    expect(resolve('services/pay/main.go', 'example.com/shop/pay/internal/db')).toBe('services/pay/internal/db/db.go')
    expect(resolve('services/pay/main.go', 'net/http')).toBeNull()
    expect(resolve('services/pay/main.go', 'github.com/other/lib')).toBeNull()
    // Another module with a folder of the same name is not this one.
    expect(resolve('services/pay/main.go', 'github.com/other/lib/internal/db')).toBeNull()
  })

  it('follows CSS imports, including Sass partials', () => {
    expect(resolve('apps/web/src/styles/site.scss', './theme.css')).toBe('apps/web/src/styles/theme.css')
    expect(resolve('apps/web/src/styles/site.scss', 'mixins')).toBe('apps/web/src/styles/_mixins.scss')
    expect(resolve('apps/web/src/styles/site.scss', 'mixins.scss')).toBe('apps/web/src/styles/_mixins.scss')
    expect(createResolver(['site.scss', 'abstracts/_index.scss'])('site.scss', 'abstracts')).toBe('abstracts/_index.scss')
    expect(resolve('apps/web/src/styles/site.scss', 'https://fonts.example/x.css')).toBeNull()
  })
})

describe('createResolver, with what package.json says', () => {
  const packageJson = (json: object) => JSON.stringify(json)

  it('goes from the built file a package names to the source it is built from', () => {
    const paths = ['packages/vite/package.json', 'packages/vite/src/node/index.ts', 'packages/vite/src/client/client.ts', 'packages/vite/types/hot.d.ts', 'playground/main.ts']
    const exports = {
      '.': './dist/node/index.js',
      './client': { types: './client.d.ts', default: './dist/client/client.mjs' },
      './types/*': { types: './types/*' },
      './internal': null,
    }
    const resolve = createResolver(paths, new Map([['packages/vite/package.json', packageJson({ name: 'vite', exports })]]))
    expect(resolve('playground/main.ts', 'vite')).toBe('packages/vite/src/node/index.ts')
    expect(resolve('playground/main.ts', 'vite/client')).toBe('packages/vite/src/client/client.ts')
    expect(resolve('playground/main.ts', 'vite/types/hot.d.ts')).toBe('packages/vite/types/hot.d.ts')
    expect(resolve('playground/main.ts', 'vite/internal')).toBeNull()
  })

  it('opens the file an ordinary import opens, not the one for a special place to run', () => {
    const paths = ['react/package.json', 'react/index.js', 'react/react.react-server.js', 'app.js']
    const exports = { '.': { 'react-server': './react.react-server.js', default: './index.js' } }
    const resolve = createResolver(paths, new Map([['react/package.json', packageJson({ name: 'react', exports })]]))
    expect(resolve('app.js', 'react')).toBe('react/index.js')
  })

  it('finds the package at the top of the repo, for its own examples', () => {
    const paths = ['package.json', 'src/index.ts', 'examples/basic.ts']
    const resolve = createResolver(paths, new Map([['package.json', packageJson({ name: 'tiny', main: 'dist/index.cjs' })]]))
    expect(resolve('examples/basic.ts', 'tiny')).toBe('src/index.ts')
  })

  it('takes the real package over a test copy with the same name, and neither of two real ones', () => {
    const paths = ['fixtures/ui/package.json', 'fixtures/ui/index.js', 'packages/ui/package.json', 'packages/ui/index.js', 'packages/a/package.json', 'packages/a/index.js', 'packages/b/package.json', 'packages/b/index.js', 'app.js']
    const manifests = new Map([
      ['fixtures/ui/package.json', packageJson({ name: 'ui' })],
      ['packages/ui/package.json', packageJson({ name: 'ui' })],
      ['packages/a/package.json', packageJson({ name: 'twin' })],
      ['packages/b/package.json', packageJson({ name: 'twin' })],
    ])
    const resolve = createResolver(paths, manifests)
    expect(resolve('app.js', 'ui')).toBe('packages/ui/index.js')
    expect(resolve('app.js', 'twin')).toBeNull()
  })

  it('takes the real package also when two test copies come before it', () => {
    const paths = ['examples/a/package.json', 'examples/a/index.js', 'examples/b/package.json', 'examples/b/index.js', 'packages/ui/package.json', 'packages/ui/index.js', 'app.js']
    const manifests = new Map(paths.filter((path) => path.endsWith('package.json')).map((path) => [path, packageJson({ name: 'ui' })]))
    expect(createResolver(paths, manifests)('app.js', 'ui')).toBe('packages/ui/index.js')
  })

  it('opens the very file a package names when it is in the repo and has no source', () => {
    const paths = ['pkg/package.json', 'pkg/index.js', 'pkg/lib/index.js', 'pkg/client.js', 'pkg/lib/client.js', 'app.js']
    const json = packageJson({ name: 'pkg', main: './lib/index.js', exports: { '.': './lib/index.js', './client': './lib/client.js' } })
    const resolve = createResolver(paths, new Map([['pkg/package.json', json]]))
    expect(resolve('app.js', 'pkg')).toBe('pkg/lib/index.js')
    expect(resolve('app.js', 'pkg/client')).toBe('pkg/lib/client.js')
  })

  it('copes with a package.json that is broken or has no name', () => {
    const resolve = createResolver(['a/package.json', 'a/index.js', 'b/package.json', 'app.js'], new Map([['a/package.json', '{ nope'], ['b/package.json', '{"type": "module"}']]))
    expect(resolve('app.js', 'a')).toBeNull()
  })
})

describe('createResolver, for Python files named like Python’s own modules', () => {
  const resolve = createResolver([
    'src/flask/__init__.py',
    'src/flask/app.py',
    'src/flask/typing.py',
    'src/flask/helpers.py',
    'src/flask/json/__init__.py',
    'tools/run.py',
    'tools/helpers.py',
    'tests/test_app.py',
  ])

  it('never takes a built-in module for a file in the repo', () => {
    expect(resolve('src/flask/app.py', 'typing')).toBeNull()
    expect(resolve('src/flask/app.py', 'typing|Any')).toBeNull()
    expect(resolve('src/flask/app.py', 'json')).toBeNull()
    expect(resolve('src/flask/app.py', '.|typing')).toBe('src/flask/typing.py')
    expect(resolve('src/flask/app.py', '.json|dumps')).toBe('src/flask/json/__init__.py')
  })

  it('finds a file beside the importing one only outside a package, as Python does', () => {
    expect(resolve('src/flask/app.py', 'helpers')).toBeNull()
    expect(resolve('tools/run.py', 'helpers')).toBe('tools/helpers.py')
    expect(resolve('tests/test_app.py', 'flask|Flask')).toBe('src/flask/__init__.py')
    expect(resolve('tests/test_app.py', 'flask.helpers')).toBe('src/flask/helpers.py')
  })
})

describe('manifestFiles', () => {
  it('lists the files that name a project, nearest the top first, and no copied-in ones', () => {
    const files: FileEntry[] = [
      ['packages/ui/deep/package.json', 50],
      ['node_modules/react/package.json', 50],
      ['services/pay/go.mod', 50],
      ['package.json', 50],
      ['src/package.json.ts', 50],
      ['empty/package.json', 0],
    ]
    expect(manifestFiles(files).map((index) => files[index][0])).toEqual(['package.json', 'services/pay/go.mod', 'packages/ui/deep/package.json'])
  })
})

describe('readableFiles', () => {
  const files: FileEntry[] = [
    ['README.md', 900],
    ['src/small.ts', 100],
    ['src/big.ts', 5_000],
    ['src/empty.ts', 0],
    ['src/huge.js', MAX_READ_BYTES + 1],
    ['node_modules/react/index.js', 700],
    ['dist/bundle.js', 700],
    ['app/models.py', 2_000],
  ]

  it('keeps source files a person wrote, biggest first', () => {
    expect(readableFiles(files).map((index) => files[index][0])).toEqual(['src/big.ts', 'app/models.py', 'src/small.ts'])
  })
})

describe('findImports', () => {
  const files: FileEntry[] = [
    ['src/a.ts', 100],
    ['src/b.ts', 100],
    ['src/c.ts', 100],
  ]

  it('turns file contents into pairs of positions, each pair once', () => {
    const contents = new Map([
      [0, "import './b'\nimport { x } from './b.ts'\nimport './c'\nimport 'react'"],
      [1, "import './a'"],
    ])
    expect(findImports(files, contents)).toEqual({ edges: [0, 1, 0, 2, 1, 0], read: 2, readable: 3, todos: [] })
  })
})

describe('TODO notes', () => {
  it('counts the ones in comments, one for each line', () => {
    expect(countTodos('a.ts', '// TODO: fix\nconst a = 1 // FIXME and TODO\n/* one\n * TODO two\n * TODO three\n */')).toBe(4)
    expect(countTodos('a.py', '# TODO: fix\nx = 1  # FIXME')).toBe(2)
    expect(countTodos('a.css', '/* TODO colors */ a { color: red }')).toBe(1)
    expect(countTodos('a.go', '// TODO(ann): faster')).toBe(1)
    expect(countTodos('a.vue', '<!-- TODO: title -->')).toBe(1)
  })

  it('leaves alone what is not a note', () => {
    // A to-do app, texts in quotes, and web addresses.
    expect(countTodos('todo.ts', "const TODO = 'TODO'\nimport { todos } from './todos' // the todo list\nconst u = 'http://a.b/TODO'")).toBe(0)
    expect(countTodos('a.py', 'text = "# TODO"\n"""\nTODO in a text\n"""')).toBe(0)
    expect(countTodos('README.md', 'TODO')).toBe(0)
  })
})

describe('dead code', () => {
  it('asks only about files that need an importer', () => {
    for (const path of ['src/cart/total.ts', 'src/Banner.tsx', 'shop/prices.py']) expect(needsAnImporter(path), path).toBe(true)
    for (const path of [
      'src/index.ts', 'src/main.py', 'src/a.test.ts', 'vite.config.ts', 'src/env.d.ts', 'src/pages/Home.tsx', 'app/blog/page.tsx', 'shop/__init__.py',
      'shop/migrations/0001_a.py', 'scripts/seed.py', 'pkg/server.go', 'src/a.css', '.github/run.js', 'tests/helpers.ts', 'flow-typed/bom.js',
    ])
      expect(needsAnImporter(path), path).toBe(false)
  })

  const files: FileEntry[] = [['src/index.ts', 1], ['src/used.ts', 1], ['src/dead.ts', 1], ['src/named.ts', 1], ['src/inPackage.ts', 1], ['package.json', 1]]
  const texts = new Map([
    [0, "import './used'\nconst later = () => load('./named')"],
    [1, 'export const a = 1'],
    [2, "export const dead = 'dead'"],
    [3, 'export const c = 1'],
    [4, 'export const d = 1'],
    [5, '{ "exports": "./dist/inPackage.js" }'],
  ])
  /** The unused files of a small repo, by path: `{ path: text }`. A text of null is a file that was not read. */
  const unusedIn = (repo: Record<string, string | null>, sizes: Record<string, number> = {}) => {
    const paths = Object.keys(repo)
    const read = paths.flatMap((path, index): [number, string][] => (repo[path] === null ? [] : [[index, repo[path]]]))
    return findImports(paths.map((path): FileEntry => [path, sizes[path] ?? 9]), new Map(read)).unused?.map((index) => paths[index])
  }

  it('finds the file that nobody imports or names', () => {
    expect(findImports(files, texts).unused).toEqual([2])
  })

  it('says nothing when a source file was not read: that one could import it', () => {
    expect(findImports(files, new Map([...texts].filter(([index]) => index !== 1))).unused).toBeUndefined()
  })

  it('knows the files that something other than an import starts', () => {
    const starts: Record<string, string> = {
      'index.html': '<script src="js/cart.js"></script>',
      'about.html': '<script src=js/cart.js defer></script>',
      Dockerfile: 'FROM python\nCMD python js/cart.py',
      Procfile: 'web: python -m shop.cart',
      'deploy.sh': 'node js/cart.js &',
      '.github/workflows/ci.yml': 'jobs:\n  a:\n    run: node js/cart.js',
      'compose.yaml': 'command: ["uvicorn", "cart:app"]',
      'report.ipynb': '{"source": ["import pandas\\n", "from js import cart\\n"]}',
      'extension/manifest.json': '{ "content_scripts": [{ "js": ["js/cart.js"] }] }',
      'page.php': "<?php script('cart') ?>",
      'build/pack.js': "bundle('js/cart.js')",
      'README.md': 'Run `python js/cart.py` first.',
    }
    for (const [path, text] of Object.entries(starts)) {
      const source = /py|uvicorn/.test(text) ? 'js/cart.py' : 'js/cart.js'
      expect(unusedIn({ [source]: 'x = 1', [path]: text }), path).toEqual([])
      expect(unusedIn({ [source]: 'x = 1', [path]: 'nothing here' }), path).toEqual([source])
      expect(unusedIn({ [source]: 'x = 1', [path]: null }), `${path}, not read`).toBeUndefined()
    }
  })

  it('knows the files that say that they are programs', () => {
    expect(unusedIn({ 'ingest.py': "def main(): pass\n\nif __name__ == '__main__':\n    main()", 'prices.py': 'x = 1' })).toEqual(['prices.py'])
    expect(unusedIn({ 'src/sync.js': '#!/usr/bin/env node\nsync()', 'src/fetch.js': 'if (require.main === module) go()' })).toEqual([])
  })

  it('gives a Python file the benefit of the doubt when an import that leads nowhere has its name', () => {
    // A repo whose folders are put on Python's path by a setting: the app cannot follow this import.
    expect(unusedIn({ 'services/api/main.py': 'from shared.prices import total', 'libs/shared/prices.py': 'x = 1', 'libs/shared/taxes.py': 'x = 1' })).toEqual(['libs/shared/taxes.py'])
  })

  it('says nothing when a file that could start others is too big to read', () => {
    const big = MAX_READ_BYTES + 1
    const repo = { 'src/cart.js': 'x', 'src/all.js': null, 'data.json': null, 'app.min.js': null, 'logo.png': null, 'docs/guide.md': null }
    expect(unusedIn(repo, { 'src/all.js': big })).toBeUndefined()
    // Data, pictures, documents and minified libraries start nothing.
    expect(unusedIn({ ...repo, 'src/all.js': 'x' }, { 'data.json': big, 'app.min.js': big })).toEqual(['src/cart.js', 'src/all.js'])
  })

  it('finds a name of more than one word', () => {
    expect(unusedIn({ 'src/Card copy.js': 'x', 'index.html': '<script src="src/Card copy.js"></script>' })).toEqual([])
    expect(unusedIn({ 'src/Card copy.js': 'x', 'index.html': '<p>Card</p>' })).toEqual(['src/Card copy.js'])
  })
})

describe('fetchImports', () => {
  /** A repo of `count` source files, biggest first, each importing the next one. */
  const repoOf = (count: number): RepoData => ({
    ...sampleRepo, owner: 'a', repo: 'b', imports: undefined,
    files: Array.from({ length: count }, (_, i): FileEntry => [`src/f${i}.ts`, 5_000 - i]),
  })
  const numberIn = (url: string) => Number(/f(\d+)\.ts$/.exec(url)![1])
  /** Answers every request with what `answer` says: a text, a status, or null for no connection. */
  const online = (answer: (file: number) => string | number | null) =>
    vi.stubGlobal('fetch', async (url: string) => {
      const said = answer(numberIn(url))
      if (said === null) throw new TypeError('Failed to fetch')
      return typeof said === 'string' ? new Response(said) : new Response('', { status: said })
    })
  const nextOf = (file: number) => `import './f${file + 1}'`
  afterEach(() => vi.unstubAllGlobals())

  it('is complete when every file was read', async () => {
    online(nextOf)
    const { imports, complete } = await fetchImports(repoOf(30))
    expect(complete).toBe(true)
    expect(imports).toMatchObject({ read: 30, readable: 30 })
    expect(imports.missed).toBeUndefined()
    expect(imports.edges).toHaveLength(29 * 2)
  })

  it('is not complete when the connection stops, early or near the end', async () => {
    for (const lostAt of [20, 57]) {
      online((file) => (file < lostAt ? nextOf(file) : null))
      const { imports, complete } = await fetchImports(repoOf(60))
      expect(complete, `lost at ${lostAt}`).toBe(false)
      expect(imports.read).toBe(lostAt)
      expect(imports.unused).toBeUndefined()
    }
  })

  it('is not complete when GitHub is busy, but is when a file is not there', async () => {
    for (const status of [403, 429, 500, 503]) {
      online((file) => (file === 4 ? status : nextOf(file)))
      expect((await fetchImports(repoOf(9))).complete, String(status)).toBe(false)
    }
    online((file) => (file === 4 ? 404 : nextOf(file)))
    expect((await fetchImports(repoOf(9))).complete).toBe(true)
  })

  it('is complete when only the limit stopped it', async () => {
    online(nextOf)
    const { imports, complete } = await fetchImports(repoOf(40), { limit: 10 })
    expect(complete).toBe(true)
    expect(imports).toMatchObject({ read: 10, readable: 40 })
  })

  it('knows exactly which files were read when the biggest ones fail', async () => {
    const data = repoOf(20)
    online((file) => (file < 5 || file === 11 ? 404 : nextOf(file)))
    const { imports } = await fetchImports(data, { limit: 15 })
    expect(imports).toMatchObject({ read: 9, missed: [0, 1, 2, 3, 4, 11] })
    const { layout } = buildCity(data)
    const { wasRead } = buildImportGraph(layout.buildings, data.files, imports)
    const read = layout.buildings.filter((building) => wasRead[building.index]).map((building) => numberIn(building.path))
    expect(read.sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10, 12, 13, 14])
  })
})

describe('buildImportGraph', () => {
  it('knows the TODO notes and the dead code of the sample', () => {
    expect(graph.todos[at('apps/web/src/pages/legacyCheckout.js')]).toBe(27)
    expect(graph.todos[at('README.md')]).toBe(0)
    expect(pathsOf(graph.unused!).sort()).toEqual(['apps/web/src/components/ProductCard copy.tsx', 'apps/web/src/components/PromoBanner.tsx'])
  })

  it('never calls a test, a script or a landmark dead', () => {
    const all = sampleRepo.files.map((_, index) => index)
    const { unused } = buildImportGraph(layout.buildings, sampleRepo.files, { ...sampleRepo.imports!, unused: all })
    expect(unused!.every((index) => ['code', 'util', 'style'].includes(layout.buildings[index].kind) && !layout.buildings[index].landmark)).toBe(true)
    expect(buildImportGraph(layout.buildings, sampleRepo.files, { edges: [], read: 0, readable: 9 }).unused).toBeNull()
  })

  const { layout } = buildCity(sampleRepo)
  const graph = buildImportGraph(layout.buildings, sampleRepo.files, sampleRepo.imports!)
  const at = (path: string) => layout.buildings.find((building) => building.path === path)!.index
  const pathsOf = (indexes: number[]) => indexes.map((index) => layout.buildings[index].path)

  it('makes one trip for every import', () => {
    expect(graph.trips).toHaveLength(sampleRepo.imports!.edges.length / 2)
    expect(graph.trips.every((trip) => trip.from !== trip.to)).toBe(true)
  })

  it('knows what a file imports and what imports it', () => {
    expect(pathsOf(graph.imports[at('apps/web/src/utils/api.ts')])).toEqual(['apps/web/src/utils/logger.ts'])
    expect(pathsOf(graph.importedBy[at('apps/web/src/utils/logger.ts')]).sort()).toEqual(['apps/web/src/utils/analytics.js', 'apps/web/src/utils/api.ts'])
    expect(graph.imports[at('README.md')]).toEqual([])
  })

  it('names the most imported files as hubs, busiest first', () => {
    expect(graph.hubs.length).toBeGreaterThan(0)
    const counts = graph.hubs.map((hub) => graph.importedBy[hub].length)
    expect(counts.every((count) => count >= HUB_MIN_IMPORTERS)).toBe(true)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    expect(pathsOf(graph.hubs)).toContain('services/api/app/models.py')
  })

  it('sends a train between projects, a bus to a hub and a car everywhere else', () => {
    const tripBetween = (from: string, to: string) => graph.trips.find((trip) => trip.from === at(from) && trip.to === at(to))!
    // The web app using the shared package: two different sectors.
    expect(tripBetween('apps/web/src/components/Navbar.tsx', 'packages/ui/src/index.ts').vehicle).toBe('train')
    // A script at the top of the repo reaching into a service counts as crossing projects too.
    expect(tripBetween('scripts/seed_db.py', 'services/api/app/models.py').vehicle).toBe('train')
    expect(tripBetween('services/api/app/routes/orders.py', 'services/api/app/models.py').vehicle).toBe('bus')
    expect(tripBetween('apps/web/src/utils/api.ts', 'apps/web/src/utils/logger.ts').vehicle).toBe('car')
    expect(new Set(graph.trips.map((trip) => trip.vehicle))).toEqual(new Set(['car', 'bus', 'train']))
  })

  it('lists one file’s trips, what it imports first', () => {
    const file = at('apps/web/src/utils/api.ts')
    const trips = tripsOf(graph, file)
    expect(trips).toHaveLength(graph.imports[file].length + graph.importedBy[file].length)
    expect(trips[0]).toMatchObject({ from: file, to: at('apps/web/src/utils/logger.ts') })
    expect(trips.slice(1).every((trip) => trip.to === file)).toBe(true)
  })

  it('marks which files were read, so unknown is not mistaken for none', () => {
    expect(graph.wasRead[at('apps/web/src/utils/api.ts')]).toBe(1)
    expect(graph.wasRead[at('README.md')]).toBe(0)
    expect(graph.filesRead).toBe(sampleRepo.imports!.read)
  })

  it('counts every source file of the sample as read, also the small ones', () => {
    for (const index of readableFiles(sampleRepo.files)) expect(graph.wasRead[at(sampleRepo.files[index][0])], sampleRepo.files[index][0]).toBe(1)
    for (let edge = 0; edge < sampleRepo.imports!.edges.length; edge += 2) {
      const from = sampleRepo.files[sampleRepo.imports!.edges[edge]][0]
      expect(graph.wasRead[at(from)], from).toBe(1)
    }
  })

  it('skips imports of files the city does not show', () => {
    const few = buildImportGraph(layout.buildings, [...sampleRepo.files, ['ghost.ts', 10]], { edges: [0, sampleRepo.files.length], read: 1, readable: 1 })
    expect(few.trips).toEqual([])
  })
})
