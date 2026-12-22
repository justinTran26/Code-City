/** Which GitHub repo the user means. */
export type RepoRef = { owner: string; repo: string }

// GitHub's own naming rules: owners are letters, digits and single hyphens.
const OWNER = /^[a-z\d](?:[a-z\d-]{0,38})$/i
const REPO = /^[\w.-]{1,100}$/

/**
 * Reads a repo out of whatever the user pasted. Accepts:
 *   owner/repo
 *   https://github.com/owner/repo
 *   github.com/owner/repo/tree/main/src   (extra path is ignored)
 *   git@github.com:owner/repo.git
 * Returns null for anything else, including links to other sites.
 */
export function parseRepoUrl(input: string): RepoRef | null {
  let text = input.trim()
  if (!text) return null

  const ssh = /^git@github\.com:(.+)$/i.exec(text)
  const web = /^(?:https?:\/\/)?(?:www\.)?github\.com\/(.+)$/i.exec(text)
  const hasHost = Boolean(ssh || web)
  if (ssh) text = ssh[1]
  else if (web) text = web[1]
  else if (text.includes(':')) return null // a link to some other site

  text = text.split(/[?#]/)[0]
  const parts = text.split('/').filter(Boolean)
  // Without "github.com" in front, only a plain "owner/repo" is unambiguous.
  if (parts.length < 2 || (!hasHost && parts.length !== 2)) return null

  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/i, '')
  if (!OWNER.test(owner) || !REPO.test(repo) || repo === '.' || repo === '..') return null
  return { owner, repo }
}

export function sameRepo(a: RepoRef, b: RepoRef): boolean {
  return a.owner.toLowerCase() === b.owner.toLowerCase() && a.repo.toLowerCase() === b.repo.toLowerCase()
}
