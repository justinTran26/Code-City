import { readableFiles } from '../imports/importData.ts'
import type { FileEntry, ImportData, RepoData } from '../types.ts'

/**
 * A made-up repo that works with no network at all. It is the fallback when
 * nothing else can be loaded.
 *
 * It is shaped like a small real product, so every part of the city shows up:
 * one app, two services and a shared package (four sectors), each with tests
 * (building sites), plus utils, styles, scripts, docs and a lockfile. One file
 * is far too big, so the "skyscraper" effect is easy to see.
 */
const files: FileEntry[] = [
  // The web app
  ['apps/web/package.json', 1_900],
  ['apps/web/vite.config.ts', 400],
  ['apps/web/tsconfig.json', 700],
  ['apps/web/index.html', 1_500],
  ['apps/web/src/main.tsx', 600],
  ['apps/web/src/App.tsx', 2_900],
  ['apps/web/src/router.tsx', 3_600],
  ['apps/web/src/i18n.ts', 2_500],
  ['apps/web/src/components/Navbar.tsx', 3_100],
  ['apps/web/src/components/ProductCard.tsx', 5_600],
  ['apps/web/src/components/ProductCard copy.tsx', 5_100],
  ['apps/web/src/components/PromoBanner.tsx', 2_200],
  ['apps/web/src/components/CartDrawer.tsx', 9_400],
  ['apps/web/src/components/SearchBar.tsx', 2_700],
  ['apps/web/src/components/Footer.tsx', 1_200],
  ['apps/web/src/pages/Home.tsx', 6_300],
  ['apps/web/src/pages/Product.tsx', 11_800],
  ['apps/web/src/pages/Cart.tsx', 8_900],
  ['apps/web/src/pages/Account.tsx', 7_400],
  ['apps/web/src/pages/legacyCheckout.js', 96_000],
  ['apps/web/src/utils/date.ts', 900],
  ['apps/web/src/utils/currency.ts', 1_400],
  ['apps/web/src/utils/api.ts', 5_200],
  ['apps/web/src/utils/validators.ts', 3_800],
  ['apps/web/src/utils/logger.ts', 2_000],
  ['apps/web/src/utils/analytics.js', 14_500],
  ['apps/web/src/styles/global.css', 6_800],
  ['apps/web/src/styles/theme.css', 2_300],
  ['apps/web/src/styles/checkout.css', 12_100],
  ['apps/web/tests/cart.test.ts', 7_700],
  ['apps/web/tests/currency.test.ts', 2_100],
  ['apps/web/tests/checkout.test.js', 3_300],
  ['apps/web/dist/app.bundle.js', 61_000],
  ['apps/web/public/logo.svg', 4_100],
  ['apps/web/public/hero.png', 48_000],
  ['apps/web/public/robots.txt', 180],

  // The API service
  ['services/api/Dockerfile', 800],
  ['services/api/pyproject.toml', 1_200],
  ['services/api/app/main.py', 2_400],
  ['services/api/app/models.py', 11_200],
  ['services/api/app/db.py', 3_000],
  ['services/api/app/health.py', 1_900],
  ['services/api/app/cron.py', 4_300],
  ['services/api/app/mailer.py', 5_400],
  ['services/api/app/routes/orders.py', 9_600],
  ['services/api/app/routes/products.py', 6_100],
  ['services/api/app/routes/auth.py', 7_300],
  ['services/api/app/utils/pagination.py', 1_600],
  ['services/api/app/utils/tokens.py', 2_800],
  ['services/api/tests/conftest.py', 1_300],
  ['services/api/tests/test_orders.py', 6_400],
  ['services/api/tests/test_products.py', 3_900],
  ['services/api/tests/test_auth.py', 5_100],

  // The payments service
  ['services/payments/Dockerfile', 700],
  ['services/payments/go.mod', 300],
  ['services/payments/migrations/001_init.sql', 2_400],
  ['services/payments/go.sum', 21_000],
  ['services/payments/main.go', 2_200],
  ['services/payments/handler.go', 8_800],
  ['services/payments/stripe.go', 13_500],
  ['services/payments/handler_test.go', 7_100],

  // Shared components
  ['packages/ui/package.json', 900],
  ['packages/ui/src/index.ts', 500],
  ['packages/ui/src/Button.tsx', 1_800],
  ['packages/ui/src/Modal.tsx', 4_200],
  ['packages/ui/src/Tooltip.tsx', 2_000],
  ['packages/ui/src/Button.stories.tsx', 2_300],
  ['packages/ui/src/tokens.css', 1_700],
  ['packages/ui/src/Button.test.tsx', 1_600],

  // The repo itself
  ['scripts/seed_db.py', 5_900],
  ['scripts/export_orders.py', 8_200],
  ['scripts/deploy.sh', 1_400],
  ['scripts/debug_orders.py', 2_200],
  ['scripts/benchmark.py', 3_100],
  ['.github/workflows/ci.yml', 2_100],
  ['examples/quickstart/index.html', 1_300],
  ['examples/quickstart/main.ts', 2_900],
  ['examples/quickstart/cart-demo.ts', 4_600],
  ['examples/quickstart/README.md', 1_500],
  ['.gitignore', 240],
  ['.editorconfig', 310],
  ['docs/setup.md', 3_400],
  ['docs/architecture.md', 9_800],
  ['docs/deploying.md', 5_200],
  ['docs/runbook.md', 4_100],
  ['README.md', 4_800],
  ['CLAUDE.md', 2_600],
  ['CHANGELOG.md', 7_200],
  ['CONTRIBUTING.md', 3_300],
  ['SECURITY.md', 1_800],
  ['package.json', 1_100],
  ['package-lock.json', 182_000],
  ['LICENSE', 1_100],
]

/**
 * Who imports whom in the made-up repo: each file, then the files it imports.
 * Real repos get this by reading the files (see src/imports). The sample has
 * no file contents, so it is written out by hand.
 */
const WEB = 'apps/web/src'
const API = 'services/api/app'
const UI = 'packages/ui/src'
const importsByFile: Record<string, string[]> = {
  [`${WEB}/main.tsx`]: [`${WEB}/App.tsx`, `${WEB}/i18n.ts`, `${WEB}/styles/global.css`],
  [`${WEB}/App.tsx`]: [`${WEB}/router.tsx`, `${WEB}/components/Navbar.tsx`, `${WEB}/components/Footer.tsx`, `${WEB}/styles/theme.css`],
  [`${WEB}/router.tsx`]: [`${WEB}/pages/Home.tsx`, `${WEB}/pages/Product.tsx`, `${WEB}/pages/Cart.tsx`, `${WEB}/pages/Account.tsx`, `${WEB}/pages/legacyCheckout.js`],
  [`${WEB}/i18n.ts`]: [`${WEB}/utils/date.ts`],
  [`${WEB}/components/Navbar.tsx`]: [`${WEB}/components/SearchBar.tsx`, `${WEB}/components/CartDrawer.tsx`, `${UI}/index.ts`],
  [`${WEB}/components/ProductCard.tsx`]: [`${WEB}/utils/currency.ts`, `${UI}/index.ts`],
  [`${WEB}/components/ProductCard copy.tsx`]: [`${WEB}/utils/currency.ts`, `${UI}/index.ts`],
  [`${WEB}/components/PromoBanner.tsx`]: [`${UI}/index.ts`],
  [`${WEB}/components/CartDrawer.tsx`]: [`${WEB}/utils/currency.ts`, `${WEB}/utils/api.ts`, `${UI}/index.ts`],
  [`${WEB}/components/SearchBar.tsx`]: [`${WEB}/utils/api.ts`],
  [`${WEB}/pages/Home.tsx`]: [`${WEB}/components/ProductCard.tsx`, `${WEB}/utils/api.ts`, `${WEB}/utils/analytics.js`],
  [`${WEB}/pages/Product.tsx`]: [`${WEB}/components/ProductCard.tsx`, `${WEB}/utils/api.ts`, `${WEB}/utils/currency.ts`, `${WEB}/utils/date.ts`, `${UI}/index.ts`],
  [`${WEB}/pages/Cart.tsx`]: [`${WEB}/components/CartDrawer.tsx`, `${WEB}/utils/api.ts`, `${WEB}/utils/currency.ts`, `${WEB}/utils/validators.ts`],
  [`${WEB}/pages/Account.tsx`]: [`${WEB}/utils/api.ts`, `${WEB}/utils/validators.ts`, `${WEB}/utils/date.ts`, `${UI}/index.ts`],
  [`${WEB}/pages/legacyCheckout.js`]: [`${WEB}/utils/api.ts`, `${WEB}/utils/validators.ts`, `${WEB}/utils/currency.ts`, `${WEB}/utils/analytics.js`, `${WEB}/styles/checkout.css`],
  [`${WEB}/utils/api.ts`]: [`${WEB}/utils/logger.ts`],
  [`${WEB}/utils/analytics.js`]: [`${WEB}/utils/logger.ts`],
  [`${WEB}/styles/global.css`]: [`${WEB}/styles/theme.css`, `${UI}/tokens.css`],
  [`${WEB}/styles/checkout.css`]: [`${WEB}/styles/theme.css`],
  'apps/web/tests/cart.test.ts': [`${WEB}/pages/Cart.tsx`, `${WEB}/components/CartDrawer.tsx`],
  'apps/web/tests/currency.test.ts': [`${WEB}/utils/currency.ts`],
  'apps/web/tests/checkout.test.js': [`${WEB}/pages/legacyCheckout.js`],

  [`${API}/main.py`]: [`${API}/routes/orders.py`, `${API}/routes/products.py`, `${API}/routes/auth.py`, `${API}/health.py`, `${API}/db.py`],
  [`${API}/models.py`]: [`${API}/db.py`],
  [`${API}/health.py`]: [`${API}/db.py`],
  [`${API}/cron.py`]: [`${API}/models.py`, `${API}/mailer.py`, `${API}/db.py`],
  [`${API}/mailer.py`]: [`${API}/models.py`],
  [`${API}/routes/orders.py`]: [`${API}/models.py`, `${API}/db.py`, `${API}/mailer.py`, `${API}/utils/pagination.py`, `${API}/utils/tokens.py`],
  [`${API}/routes/products.py`]: [`${API}/models.py`, `${API}/db.py`, `${API}/utils/pagination.py`],
  [`${API}/routes/auth.py`]: [`${API}/models.py`, `${API}/db.py`, `${API}/utils/tokens.py`],
  'services/api/tests/conftest.py': [`${API}/main.py`, `${API}/db.py`],
  'services/api/tests/test_orders.py': [`${API}/routes/orders.py`, `${API}/models.py`],
  'services/api/tests/test_products.py': [`${API}/routes/products.py`],
  'services/api/tests/test_auth.py': [`${API}/routes/auth.py`, `${API}/utils/tokens.py`],

  [`${UI}/index.ts`]: [`${UI}/Button.tsx`, `${UI}/Modal.tsx`, `${UI}/Tooltip.tsx`],
  [`${UI}/Button.tsx`]: [`${UI}/tokens.css`],
  [`${UI}/Modal.tsx`]: [`${UI}/Button.tsx`, `${UI}/tokens.css`],
  [`${UI}/Tooltip.tsx`]: [`${UI}/tokens.css`],
  [`${UI}/Button.stories.tsx`]: [`${UI}/Button.tsx`],
  [`${UI}/Button.test.tsx`]: [`${UI}/Button.tsx`],

  'scripts/seed_db.py': [`${API}/models.py`, `${API}/db.py`],
  'scripts/export_orders.py': [`${API}/models.py`, `${API}/db.py`],
  'scripts/debug_orders.py': [`${API}/models.py`],
  'scripts/benchmark.py': [`${API}/routes/orders.py`],
  'examples/quickstart/main.ts': ['examples/quickstart/cart-demo.ts', `${UI}/index.ts`],
  'examples/quickstart/cart-demo.ts': [`${UI}/index.ts`],
}

/** How many TODO notes the comments of each file have. */
const todosByFile: Record<string, number> = {
  [`${WEB}/pages/legacyCheckout.js`]: 27,
  [`${WEB}/utils/analytics.js`]: 5,
  [`${WEB}/components/CartDrawer.tsx`]: 2,
  [`${API}/routes/orders.py`]: 3,
  [`${API}/cron.py`]: 1,
  'services/payments/stripe.go': 12,
}

/** Files that no other file imports or names. */
const unusedFiles = [`${WEB}/components/ProductCard copy.tsx`, `${WEB}/components/PromoBanner.tsx`]

function sampleImports(): ImportData {
  const position = new Map(files.map(([path], index) => [path, index]))
  const at = (path: string): number => {
    const index = position.get(path)
    if (index === undefined) throw new Error(`The sample's imports name a file it does not have: ${path}`)
    return index
  }
  const edges: number[] = []
  for (const [from, targets] of Object.entries(importsByFile)) for (const to of targets) edges.push(at(from), at(to))
  // A real repo of this size is read in full, so every source file counts as read. A file that is not in the list above imports nothing.
  const count = readableFiles(files).length
  const todos = Object.entries(todosByFile).flatMap(([path, notes]) => [at(path), notes])
  return { edges, read: count, readable: count, todos, unused: unusedFiles.map(at) }
}

export const sampleRepo: RepoData = {
  owner: '',
  repo: 'sample-shop',
  branch: 'main',
  description: 'Sample shop with one app, two services and one shared package',
  stars: 0,
  fetchedAt: 0,
  files,
  imports: sampleImports(),
}
