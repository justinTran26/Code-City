import type { RepoRef } from './parseRepoUrl.ts'

/**
 * Repos that ship with the app as saved snapshots in `public/showcase/`.
 * They load without any GitHub request, so demos never hit the rate limit.
 * Refresh the snapshots with `npm run showcase`.
 */
export type ShowcaseRepo = { owner: string; repo: string; blurb: string; /** The address it had before. GitHub sends people on from there. */ formerly?: RepoRef }

export const SHOWCASE: ShowcaseRepo[] = [
  { owner: 'pallets', repo: 'flask', blurb: 'Small Python web framework' },
  { owner: 'vitejs', repo: 'vite', blurb: 'Medium TypeScript build tool' },
  { owner: 'react', repo: 'react', blurb: 'Large JavaScript library', formerly: { owner: 'facebook', repo: 'react' } },
]

/** The city shown when the page opens with no repo in the address. */
export const DEFAULT_SHOWCASE = SHOWCASE[1]

export function showcaseFileName(owner: string, repo: string): string {
  return `${owner}--${repo}.json`.toLowerCase()
}
