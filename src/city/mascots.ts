/**
 * Easter eggs: small characters and objects that turn up beside files a
 * developer knows by name. A whale swims next to every Dockerfile, a ghost
 * haunts anything called "legacy" (and every file that nobody uses: see eggProps.ts), a little alien keeps every Markdown document
 * company, and so on.
 *
 * They are for fun. Nothing here changes what a building means: its shape is
 * still the kind of file and its color the language. The details panel says
 * which egg a file has and why, so none of them stays a riddle.
 *
 * This file only decides which file gets which mascot, from its path alone.
 * props.ts places them and mascotShapes.ts draws them.
 */

import { kindOf } from './fileKinds.ts'
import { isDockerfile } from './landmarks.ts'

export type MascotKind =
  | 'alien'
  | 'whale'
  | 'ghost'
  | 'robot'
  | 'ladybug'
  | 'duck'
  | 'rocket'
  | 'key'
  | 'barrels'
  | 'gopher'
  | 'crab'
  | 'snake'
  | 'coffee'
  | 'gem'
  | 'coins'
  | 'blackhole'

export type MascotInfo = {
  /** What it is, as the details panel names it. */
  label: string
  /** Why this file has it: one short line. */
  why: string
}

export const MASCOTS: Record<MascotKind, MascotInfo> = {
  alien: { label: 'A Claude alien', why: 'Each Markdown document has one alien. An instruction file for AI agents, for example CLAUDE.md or AGENTS.md, has three.' },
  whale: { label: 'A whale', why: 'This file is for Docker. The whale is the symbol of Docker.' },
  ghost: { label: 'A ghost', why: 'The name of the file or its folder contains "legacy", "deprecated", "obsolete" or a similar word.' },
  robot: { label: 'A robot', why: 'This file is for bots, for example Dependabot or Renovate.' },
  ladybug: { label: 'A ladybug', why: 'The file name contains "bug", "hack", "hotfix" or a similar word.' },
  duck: { label: 'A rubber duck', why: 'The file name contains "debug" or a similar word. Tell the duck about the problem.' },
  rocket: { label: 'A rocket', why: 'The file name contains "deploy", "release", "publish" or a similar word. The rocket flies now and then. On Friday it stays on the ground.' },
  key: { label: 'A golden key', why: 'This file can contain secrets, for example passwords, keys or certificates.' },
  barrels: { label: 'Database barrels', why: 'This file is for a database. The barrels contain the data.' },
  gopher: { label: 'A gopher', why: 'This file is for a Go project. The gopher is the symbol of Go.' },
  crab: { label: 'A crab', why: 'This file is for a Rust project. The crab is the symbol of Rust.' },
  snake: { label: 'A snake', why: 'This file is for a Python project.' },
  coffee: { label: 'A cup of coffee', why: 'This file is for a Java project.' },
  gem: { label: 'A ruby', why: 'This file is for a Ruby project.' },
  coins: { label: 'A stack of coins', why: 'The file name contains "funding", "billing", "pricing" or a similar word. The coins are for money.' },
  blackhole: { label: 'A black hole', why: 'This folder contains dependencies that are in the repo. A black hole is very heavy, and so is this folder.' },
}

export const MASCOT_KINDS = Object.keys(MASCOTS) as MascotKind[]

/** Folders that hold committed dependencies. The black hole hangs over the outermost one. */
const DEPENDENCY_FOLDERS = new Set(['node_modules', 'bower_components', 'vendor', 'third_party'])

/** Instruction files for AI coding agents, and the folders their settings live in. */
const AGENT_FILES = new Set(['claude.md', 'agents.md', 'gemini.md', 'copilot-instructions.md', '.cursorrules', 'llms.txt', 'skill.md'])
const AGENT_FOLDERS = new Set(['.claude', '.cursor', '.agents'])

/** "legacyCheckout.js" and "legacy_checkout.js" both become the words "legacy checkout js". */
export function wordsOf(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function hasWord(words: string[], wanted: ReadonlySet<string>): boolean {
  return words.some((word) => wanted.has(word))
}

const GHOST_WORDS = new Set(['legacy', 'deprecated', 'obsolete', 'graveyard', 'zombie', 'old'])
const BOT_WORDS = new Set(['bot', 'bots', 'robot', 'robots', 'dependabot', 'renovate', 'renovatebot'])
const BUG_WORDS = new Set(['bug', 'bugs', 'bugfix', 'hack', 'hacks', 'hotfix', 'workaround', 'workarounds', 'kludge', 'fixme', 'quirk', 'quirks'])
const DUCK_WORDS = new Set(['debug', 'debugger', 'debugging', 'duck'])
const ROCKET_WORDS = new Set(['deploy', 'deployment', 'release', 'publish', 'launch', 'rocket'])
const MONEY_WORDS = new Set(['funding', 'sponsor', 'sponsors', 'billing', 'invoice', 'invoices', 'pricing'])
const KEY_EXTENSIONS = new Set(['pem', 'key', 'crt', 'p12', 'pfx', 'keystore'])
const DATABASE_EXTENSIONS = new Set(['sql', 'prisma', 'sqlite', 'sqlite3', 'db'])

/** True for CLAUDE.md, AGENTS.md and the files in a .claude folder: these get three aliens, not one. */
export function isAgentFile(path: string): boolean {
  const parts = path.toLowerCase().split('/')
  const name = parts[parts.length - 1]
  return AGENT_FILES.has(name) || parts.slice(0, -1).some((part) => AGENT_FOLDERS.has(part))
}

/**
 * The outermost folder of committed dependencies this path is inside
 * ("web/node_modules" for "web/node_modules/react/index.js"), or null.
 */
export function dependencyFolderOf(path: string): string | null {
  const parts = path.split('/')
  const at = parts.slice(0, -1).findIndex((part) => DEPENDENCY_FOLDERS.has(part.toLowerCase()))
  return at === -1 ? null : parts.slice(0, at + 1).join('/')
}

/**
 * The mascot that stands by this file, or null for most files. The best-known
 * names win over the general rules, and Markdown's alien comes last, so a
 * "legacy.md" is haunted first and a document second.
 */
export function mascotOf(path: string): MascotKind | null {
  const parts = path.split('/')
  const name = parts[parts.length - 1]
  const lower = name.toLowerCase()
  const extension = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : ''

  if (isAgentFile(path)) return 'alien'
  // Files inside committed dependencies share the one black hole over their folder (see props.ts).
  if (dependencyFolderOf(path)) return null

  if (isDockerfile(name) || /^dockerfile[-_]/.test(lower) || lower === 'containerfile' || lower === '.dockerignore') return 'whale'
  if (/^(docker-)?compose(\.[a-z0-9-]+)?\.ya?ml$/.test(lower)) return 'whale'

  if (lower === 'go.mod' || lower === 'go.work') return 'gopher'
  if (lower === 'cargo.toml') return 'crab'
  if (lower === 'pyproject.toml' || lower === 'setup.py' || lower === 'setup.cfg' || lower === 'pipfile' || /^requirements([-_.][a-z0-9-]+)?\.txt$/.test(lower)) return 'snake'
  if (lower === 'pom.xml' || lower === 'build.gradle' || lower === 'build.gradle.kts' || lower === 'settings.gradle' || lower === 'settings.gradle.kts') return 'coffee'
  if (lower === 'gemfile' || extension === 'gemspec') return 'gem'

  if (lower === '.env' || lower.startsWith('.env.') || lower === 'id_rsa' || lower === 'id_ed25519' || KEY_EXTENSIONS.has(extension)) return 'key'
  if (DATABASE_EXTENSIONS.has(extension)) return 'barrels'

  // From here on it is words in the file's own name. A folder's name counts for ghosts only: a whole
  // "legacy" folder is haunted, but a "release" folder is not a row of rockets.
  const words = wordsOf(name)
  const stem = words.slice(0, extension && words.length > 1 ? -1 : undefined)
  const folders = parts.slice(0, -1).flatMap(wordsOf)
  if (hasWord(stem, GHOST_WORDS) || hasWord(folders, GHOST_WORDS)) return 'ghost'
  if (hasWord(stem, BOT_WORDS)) return 'robot'
  if (hasWord(stem, BUG_WORDS)) return 'ladybug'
  if (hasWord(stem, DUCK_WORDS)) return 'duck'
  if (hasWord(stem, ROCKET_WORDS)) return 'rocket'
  if (hasWord(stem, MONEY_WORDS)) return 'coins'

  // Only documents. The snapshots of a test tool can be Markdown too, and a repo can have thousands of them.
  if ((extension === 'md' || extension === 'mdx' || extension === 'markdown') && kindOf(path) === 'docs') return 'alien'
  return null
}
