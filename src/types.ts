/**
 * One node in a repo's file tree. All parts of the app share this data shape.
 * Later phases only add optional fields, so the renderer keeps working.
 */
export type CityNode = {
  path: string // "src/utils/date.ts"
  name: string // "date.ts"
  kind: 'file' | 'dir'
  sizeBytes?: number // phase 1: the line count is estimated from this, and that drives building height
  lines?: number // phase 2
  complexity?: number // phase 2
  fixCommits?: number // phase 3: drives fire
  children?: CityNode[]
}

/** One file as a compact pair, so a whole repo is cheap to store and send. */
export type FileEntry = [path: string, sizeBytes: number]

/** Everything the app knows about one repo. Stored as-is in the cache and in showcase files. */
export type RepoData = {
  owner: string // empty for the built-in sample
  repo: string
  branch: string
  description: string
  stars: number
  fetchedAt: number // milliseconds since 1970
  files: FileEntry[]
  /** Which files import which. Missing until the files' contents have been read: see src/imports. */
  imports?: ImportData
}

/**
 * Which files import which, found by reading the files themselves.
 * This is what the traffic in the city shows. What else the text of the files
 * tells (TODO notes, files nobody uses) is kept here too.
 */
export type ImportData = {
  /** Pairs of positions in `files`, flattened: [importer, imported, importer, imported, ...]. */
  edges: number[]
  /** How many files were read. */
  read: number
  /** How many files could have been read (a language we understand, and not huge). Over `read` when the browser's limit was reached. */
  readable: number
  /** The gaps: source files that the app asked for and did not get, as positions in `files`. Missing when there are none. */
  missed?: number[]
  /** The files with TODO or FIXME notes: [file, how many, file, how many, ...]. See src/imports/todos.ts. */
  todos?: number[]
  /** Files that no other file imports or starts, so they may be dead code. Missing when a file that could use them was not read. See src/imports/unused.ts. */
  unused?: number[]
}

/** Where a loaded repo came from. */
export type RepoSource = 'github' | 'cache' | 'showcase' | 'sample'

export type LoadedRepo = {
  data: RepoData
  source: RepoSource
  /** Set when fresh data could not be fetched and an older copy is shown instead. */
  warning?: string
  /** Set when this is the repo that the page address asked for. The file in the address belongs to it. */
  fromAddress?: true
  /** Set on the sample when it only stands in for a repo that could not be loaded: "owner/name". */
  insteadOf?: string
}
