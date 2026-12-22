/**
 * File search for the "fly to file" box. Plain substring matching, ranked so
 * that the most likely file comes first.
 */

type Searchable = { path: string; name: string }

export type FileSearch = (query: string, limit?: number) => number[]

/**
 * Prepares a list of files for searching and returns the search function.
 * The function returns positions in the original list, best match first.
 *
 * Every word in the query must appear somewhere in the path. Ranking uses the
 * first word: exact file name, then name starts with it, then name contains it,
 * then only the folder path contains it. Ties go to the shorter path.
 */
export function createFileSearch(files: Searchable[]): FileSearch {
  const paths = files.map((file) => file.path.toLowerCase())
  const names = files.map((file) => file.name.toLowerCase())

  return (query, limit = 50) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) return []
    const first = words[0]

    const matches: { index: number; rank: number }[] = []
    for (let i = 0; i < paths.length; i++) {
      const path = paths[i]
      if (!words.every((word) => path.includes(word))) continue
      const name = names[i]
      let rank = 3
      if (name === first) rank = 0
      else if (name.startsWith(first)) rank = 1
      else if (name.includes(first)) rank = 2
      matches.push({ index: i, rank })
    }

    matches.sort(
      (a, b) =>
        a.rank - b.rank ||
        paths[a.index].length - paths[b.index].length ||
        (paths[a.index] < paths[b.index] ? -1 : 1),
    )
    return matches.slice(0, limit).map((match) => match.index)
  }
}
