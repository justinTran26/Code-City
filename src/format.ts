/** Small helpers that turn numbers into text for the screen. */

const UNITS = ['B', 'KB', 'MB', 'GB']

/** 950 -> "950 B", 1536 -> "1.5 KB", 5_000_000 -> "4.8 MB" */
export function formatBytes(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  if (unit === 0) return `${Math.round(value)} B`
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`
}

/** 12345 -> "12,345" */
export function formatCount(count: number): string {
  return count.toLocaleString('en-US')
}

/** "file" -> "files", "library" -> "libraries", "control box" -> "control boxes" */
export function pluralOf(word: string): string {
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`
  return word + (/(s|x|ch|sh)$/.test(word) ? 'es' : 's')
}

/** 1 -> "1 file", 12345 -> "12,345 files" */
export function plural(count: number, word: string): string {
  return `${formatCount(count)} ${count === 1 ? word : pluralOf(word)}`
}

/** 234000 -> "234k", 1500 -> "1.5k", 80 -> "80" */
export function formatCompact(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`
  if (count >= 10_000) return `${Math.round(count / 1000)}k`
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`
  return String(count)
}

/** 1 -> "1st", 22 -> "22nd", 113 -> "113th" */
export function ordinal(n: number): string {
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${formatCount(n)}th`
  const suffix = ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'
  return `${formatCount(n)}${suffix}`
}

/** 0.1234 -> "12.3%", 0.0004 -> "<0.1%" */
export function formatShare(fraction: number): string {
  if (fraction > 0 && fraction < 0.001) return '<0.1%'
  return `${(fraction * 100).toFixed(1)}%`
}

/** "less than 1 minute ago", "5 minutes ago", "3 hours ago", "2 days ago" */
export function timeAgo(then: number, now: number = Date.now()): string {
  const minutes = Math.floor((now - then) / 60_000)
  if (minutes < 1) return 'less than 1 minute ago'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

/** A clock time such as "3:45 PM", for "try again after ..." messages. */
export function formatClock(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

/** "Dec 21, 2026" */
export function formatDate(time: number): string {
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
