/**
 * Saves a snapshot of each showcase repo into public/showcase/, so the app can
 * show them without calling GitHub. Run with: npm run showcase
 *
 * Needs Node.js 22.18 or newer (it runs TypeScript directly). Uses two GitHub
 * API requests per repo, plus one download of the repo's source code to find
 * which files import which (that download does not count against the API's
 * hourly allowance). Set the GITHUB_TOKEN environment variable to use your own
 * request allowance instead of the shared 60 per hour.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { fetchRepo } from '../src/github/api.ts'
import { SHOWCASE, showcaseFileName } from '../src/github/showcase.ts'
import { findImports, manifestFiles, readableFiles, starterFiles } from '../src/imports/importData.ts'
import type { RepoData } from '../src/types.ts'

const outDir = new URL('../public/showcase/', import.meta.url)
await mkdir(outDir, { recursive: true })

/**
 * Reads the files out of a .tar archive (the format GitHub's source download
 * uses once unzipped). Returns each wanted file's text by its path.
 */
function readTar(archive: Buffer, wanted: ReadonlySet<string>): Map<string, string> {
  const found = new Map<string, string>()
  let offset = 0
  let longPath: string | null = null
  while (offset + 512 <= archive.length) {
    const header = archive.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const text = (from: number, length: number) => header.toString('utf8', from, from + length).replace(/\0.*$/, '')
    const size = parseInt(text(124, 12).trim() || '0', 8)
    const type = text(156, 1)
    const body = archive.subarray(offset + 512, offset + 512 + size)
    offset += 512 + Math.ceil(size / 512) * 512

    if (type === 'x') {
      // An extra header carrying a path too long for the normal one: "27 path=some/long/path\n".
      const match = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))
      if (match) longPath = match[1]
      continue
    }
    if (type === 'L') {
      longPath = body.toString('utf8').replace(/\0.*$/, '')
      continue
    }
    if (type === 'g') continue
    const prefix = text(345, 155)
    const full = longPath ?? (prefix ? `${prefix}/${text(0, 100)}` : text(0, 100))
    longPath = null
    if (type !== '0' && type !== '' && type !== '2') continue
    // GitHub puts everything inside one folder named after the repo and commit.
    const path = full.slice(full.indexOf('/') + 1)
    // A link to a different file has no text of its own, only the path it leads to. The browser gets that path as its text, too.
    if (wanted.has(path)) found.set(path, type === '2' ? text(157, 100) : body.toString('utf8'))
  }
  return found
}

async function withImports(data: RepoData): Promise<RepoData> {
  const branch = data.branch.split('/').map(encodeURIComponent).join('/')
  const response = await fetch(`https://codeload.github.com/${data.owner}/${data.repo}/tar.gz/refs/heads/${branch}`)
  if (!response.ok) throw new Error(`Could not download the source of ${data.owner}/${data.repo} (${response.status}).`)
  const archive = gunzipSync(Buffer.from(await response.arrayBuffer()))

  const wanted = [...readableFiles(data.files), ...manifestFiles(data.files), ...(starterFiles(data.files) ?? [])]
  const found = readTar(archive, new Set(wanted.map((index) => data.files[index][0])))
  const texts = new Map<number, string>()
  for (const index of wanted) {
    const text = found.get(data.files[index][0])
    if (text !== undefined) texts.set(index, text)
  }
  return { ...data, imports: findImports(data.files, texts) }
}

for (const { owner, repo } of SHOWCASE) {
  const data = await withImports(await fetchRepo({ owner, repo }, process.env.GITHUB_TOKEN))
  const file = new URL(showcaseFileName(owner, repo), outDir)
  const json = JSON.stringify(data)
  await writeFile(file, json)
  const imports = data.imports
  console.log(
    `${owner}/${repo}: ${data.files.length} files, ${imports ? imports.edges.length / 2 : 0} imports from ${imports?.read ?? 0} files read, ${(json.length / 1024).toFixed(0)} KB`,
  )
}
