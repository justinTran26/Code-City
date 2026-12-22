import type { Building } from './layout.ts'
import { dependencyFolderOf, wordsOf } from './mascots.ts'

/**
 * Easter eggs, part two: the buildings every town has. The file that handles
 * routing gets a train station, the health check a hospital, SECURITY.md a
 * police station, and so on.
 *
 * Like the mascots (mascots.ts), these are for fun and change nothing about
 * what a building means. The file stays the building it was: the same height
 * (lines of code), the same color (language), the same shape (kind of file).
 *
 * Each gets a sign with a picture, the venue's name, and the name of the
 * file with the word that brought the venue here lit up (see pictureSigns.ts). So
 * the sign itself says what it is and why it is there. The few where the file's
 * job really is the venue's job (the payments code is the bank, the mailer is
 * the post office) also have a figure on the roof and a shop front at street
 * level. The details panel explains it once more in words.
 *
 * Each project (the repo itself, and every sector) gets at most one of each,
 * so a repo with two hundred Storybook files has one movie theater, not two
 * hundred. This file decides which file gets which, from paths alone.
 * venueProps.ts places the pieces, and pictureSigns.ts and venueShapes.ts draw them.
 */

export type VenueKind =
  | 'police'
  | 'fire'
  | 'hospital'
  | 'station'
  | 'grocery'
  | 'cinema'
  | 'school'
  | 'museum'
  | 'post'
  | 'bank'
  | 'embassy'
  | 'clock'
  | 'lighthouse'
  | 'lab'
  | 'checkpoint'

export type VenueInfo = {
  /** What it is, as the details panel names it. */
  label: string
  /** The words on its sign. */
  board: readonly [string] | readonly [string, string]
  /** What it does in the city, which is also what the file does: one short line. */
  job: string
  /**
   * True for the few venues where the file literally does the venue's job.
   * Those get a shop front and a figure on the roof as well as the sign.
   */
  full?: boolean
}

export const VENUES: Record<VenueKind, VenueInfo> = {
  police: { label: 'A police station', board: ['POLICE'], job: 'The police keep the city safe.' },
  fire: { label: 'A fire station', board: ['FIRE', 'STATION'], job: 'The fire department helps in an emergency.' },
  hospital: { label: 'A hospital', board: ['HOSPITAL'], job: 'A hospital examines the health of the system.' },
  station: { label: 'A train station', board: ['TRAIN', 'STATION'], job: 'A train station sends each request to the correct place.' },
  grocery: { label: 'A grocery store', board: ['GROCERY', 'STORE'], job: 'A grocery store keeps the items that the app uses.' },
  cinema: { label: 'A movie theater', board: ['MOVIES'], job: 'A movie theater shows the product.' },
  school: { label: 'A school', board: ['SCHOOL'], job: 'A school teaches new developers.' },
  museum: { label: 'A museum', board: ['MUSEUM'], job: 'A museum keeps the history of the project.' },
  post: { label: 'A post office', board: ['POST', 'OFFICE'], job: 'A post office sends messages.', full: true },
  bank: { label: 'A bank', board: ['BANK'], job: 'A bank controls the money.', full: true },
  embassy: { label: 'An embassy', board: ['EMBASSY'], job: 'An embassy speaks other languages.' },
  clock: { label: 'A clock tower', board: ['CLOCK', 'TOWER'], job: 'A clock tower starts tasks at set times.', full: true },
  lighthouse: { label: 'A lighthouse', board: ['LIGHTHOUSE'], job: 'A lighthouse monitors the system, day and night.' },
  lab: { label: 'A laboratory', board: ['LAB'], job: 'A laboratory is the place for experiments. Be careful.', full: true },
  checkpoint: { label: 'A checkpoint', board: ['CHECKPOINT'], job: 'A checkpoint controls who can go in.', full: true },
}

export const VENUE_KINDS = Object.keys(VENUES) as VenueKind[]

/** Files known by their whole name, without the extension. */
// A Map and not an object: an object also has an answer for "constructor".
const BY_NAME = new Map<string, VenueKind>(Object.entries({
  security: 'police',
  codeowners: 'police',
  contributing: 'school',
  changelog: 'museum',
  history: 'museum',
  changes: 'museum',
  releases: 'museum',
  news: 'museum',
}))

/** Words in a file's name, in the order they are tried. */
const BY_WORD: [kind: VenueKind, words: ReadonlySet<string>][] = [
  ['police', new Set(['security', 'police', 'audit'])],
  ['fire', new Set(['incident', 'incidents', 'oncall', 'pagerduty', 'runbook', 'runbooks', 'alert', 'alerts', 'alerting', 'alarm', 'alarms', 'emergency', 'outage', 'postmortem'])],
  ['hospital', new Set(['health', 'healthcheck', 'healthz', 'doctor', 'diagnostics', 'diagnose', 'heartbeat', 'liveness', 'readiness'])],
  ['station', new Set(['routes', 'router', 'routers', 'routing', 'urls'])],
  ['grocery', new Set(['store', 'stores', 'cart', 'basket', 'inventory', 'catalog', 'shop'])],
  ['cinema', new Set(['stories', 'story', 'storybook', 'demo', 'video', 'videos', 'trailer', 'movie'])],
  ['school', new Set(['contributing', 'tutorial', 'tutorials', 'guide', 'guides', 'lesson', 'lessons', 'onboarding'])],
  ['museum', new Set(['changelog', 'archive', 'archives'])],
  ['post', new Set(['mail', 'mailer', 'email', 'emails', 'smtp', 'notification', 'notifications', 'notify', 'notifier', 'webhook', 'webhooks', 'newsletter', 'sms', 'inbox'])],
  ['bank', new Set(['bank', 'payment', 'payments', 'billing', 'invoice', 'invoices', 'stripe', 'paypal', 'wallet', 'ledger'])],
  ['embassy', new Set(['i18n', 'l10n', 'locale', 'locales', 'translation', 'translations', 'translate', 'intl'])],
  ['clock', new Set(['cron', 'crontab', 'scheduler', 'schedule', 'schedules', 'timer', 'timers', 'clock'])],
  ['lighthouse', new Set(['logger', 'logging', 'metrics', 'telemetry', 'monitoring', 'monitor', 'observability', 'tracing', 'sentry', 'lighthouse', 'lighthouserc'])],
  ['lab', new Set(['experimental', 'experiment', 'experiments', 'bench', 'benchmark', 'benchmarks', 'lab', 'labs'])],
  ['checkpoint', new Set(['auth', 'authn', 'authz', 'authentication', 'authorization', 'login', 'signin', 'oauth', 'middleware', 'permissions', 'guard', 'guards', 'acl', 'rbac'])],
]

const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'mkv', 'avi'])
/** Files that speak for their folder: "router/index.ts" is the router. */
const STAND_IN_NAMES = new Set(['index', 'main', 'mod', '__init__', 'init'])

function isVideo(path: string): boolean {
  return VIDEO_EXTENSIONS.has(path.slice(path.lastIndexOf('.') + 1).toLowerCase())
}

export type VenueMatch = {
  kind: VenueKind
  /** 3: known by its whole name. 2: a word in its own name. 1: it speaks for a folder with such a name. */
  strength: number
  /** The part of the path that says so: "SECURITY.md", or "router/index.ts" if it is the folder. */
  shown: string
  /** Where the word stands in it. */
  word: readonly [from: number, to: number]
}

/** Why a file has its venue, in words. */
export function whyVenue(path: string, kind: VenueKind): string {
  const match = venueMatch(path)
  const { job } = VENUES[kind]
  if (!match) return job
  const word = match.shown.slice(...match.word)
  if (isVideo(path) && match.word[1] === match.shown.length) return `This file is a video. ${job}`
  return `The ${match.strength === 1 ? 'folder' : 'file'} name contains "${word}". ${job}`
}

/**
 * The town building this file's name asks for, and how clearly it asks. Null
 * for most files. Whether it gets one is decided per project by `assignVenues`.
 */
export function venueMatch(path: string): VenueMatch | null {
  if (dependencyFolderOf(path)) return null
  const parts = path.split('/')
  const name = parts[parts.length - 1]
  const lower = name.toLowerCase()
  const dot = lower.indexOf('.', 1)
  const whole = dot === -1 ? lower : lower.slice(0, dot)
  const extension = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : ''

  const known = BY_NAME.get(whole)
  // Only the real thing: SECURITY.md or CHANGELOG, not changes.ts.
  if (known && (dot === -1 || ['md', 'mdx', 'markdown', 'txt', 'rst'].includes(extension))) return { kind: known, strength: 3, shown: name, word: [0, whole.length] }
  if (VIDEO_EXTENSIONS.has(extension)) return { kind: 'cinema', strength: 2, shown: name, word: [name.length - extension.length, name.length] }

  const words = wordsOf(name)
  const stem = words.slice(0, extension && words.length > 1 ? -1 : undefined)
  const found = findWord(stem)
  if (found) return { kind: found.kind, strength: 2, shown: name, word: placeOf(found.word, lower) }

  if (STAND_IN_NAMES.has(whole) && parts.length > 1) {
    const folder = parts[parts.length - 2]
    const inFolder = findWord(wordsOf(folder))
    if (inFolder) return { kind: inFolder.kind, strength: 1, shown: `${folder}/${name}`, word: placeOf(inFolder.word, folder.toLowerCase()) }
  }
  return null
}

function findWord(words: readonly string[]): { kind: VenueKind; word: string } | null {
  for (const [kind, wanted] of BY_WORD) {
    const word = words.find((each) => wanted.has(each))
    if (word) return { kind, word }
  }
  return null
}

function placeOf(word: string, text: string): [from: number, to: number] {
  const from = Math.max(text.indexOf(word), 0)
  return [from, from + word.length]
}

/**
 * Which buildings are dressed up as what: at most one of each venue per
 * project. The clearest name wins, then the file nearest the top of the
 * project, then the longest one.
 *
 * Landmarks are left alone (they already have a building all of their own),
 * and so are test files and warehouses, whose shapes leave no room for a sign,
 * and pictures, which only show the thing their name mentions.
 */
export function assignVenues(buildings: readonly Building[]): Map<number, VenueKind> {
  type Candidate = { building: Building; strength: number; depth: number }
  const best = new Map<string, Candidate>()
  for (const building of buildings) {
    if (building.landmark || building.kind === 'test' || building.kind === 'generated') continue
    const match = venueMatch(building.path)
    if (!match) continue
    // A picture of a login page is not the login. The only billboard that gets dressed up is a video: it is the movie.
    if (building.kind === 'asset' && !isVideo(building.path)) continue
    const candidate = { building, strength: match.strength, depth: building.path.split('/').length }
    const slot = `${building.sector ?? 'repo'}:${match.kind}`
    const holder = best.get(slot)
    if (!holder || isBetter(candidate, holder)) best.set(slot, candidate)
  }
  const assigned = new Map<number, VenueKind>()
  for (const [slot, { building }] of best) assigned.set(building.index, slot.slice(slot.indexOf(':') + 1) as VenueKind)
  return assigned

  function isBetter(a: Candidate, b: Candidate): boolean {
    if (a.strength !== b.strength) return a.strength > b.strength
    if (a.depth !== b.depth) return a.depth < b.depth
    const lines = (a.building.lines ?? 0) - (b.building.lines ?? 0)
    if (lines !== 0) return lines > 0
    return a.building.path < b.building.path
  }
}

const assignedFor = new WeakMap<readonly Building[], Map<number, VenueKind>>()

/** `assignVenues`, worked out once per city. */
export function venuesOf(buildings: readonly Building[]): Map<number, VenueKind> {
  let assigned = assignedFor.get(buildings)
  if (!assigned) {
    assigned = assignVenues(buildings)
    assignedFor.set(buildings, assigned)
  }
  return assigned
}
