import type { CityNode, FileEntry } from '../types.ts'

/**
 * Turns a flat list of file paths into the nested folder tree the city is built from.
 *
 * Folders that hold nothing but one other folder are merged into a single
 * district ("src/main/java"), the same way GitHub shows them. Without this,
 * deep Java-style paths would stack many empty platforms on top of each other.
 * A merged folder keeps the path of its deepest part.
 */
export function buildTree(rootName: string, files: FileEntry[]): CityNode {
  const root: CityNode = { path: '', name: rootName, kind: 'dir', children: [] }
  const folders = new Map<string, CityNode>([['', root]])

  for (const [path, sizeBytes] of files) {
    const parts = path.split('/')
    let parent = root
    let prefix = ''
    for (let i = 0; i < parts.length - 1; i++) {
      prefix = prefix ? `${prefix}/${parts[i]}` : parts[i]
      let folder = folders.get(prefix)
      if (!folder) {
        folder = { path: prefix, name: parts[i], kind: 'dir', children: [] }
        folders.set(prefix, folder)
        parent.children!.push(folder)
      }
      parent = folder
    }
    parent.children!.push({ path, name: parts[parts.length - 1], kind: 'file', sizeBytes })
  }

  mergeSingleFolderChains(root)
  return root
}

function mergeSingleFolderChains(folder: CityNode): void {
  const children = folder.children ?? []
  for (let i = 0; i < children.length; i++) {
    let child = children[i]
    if (child.kind !== 'dir') continue
    while (child.children?.length === 1 && child.children[0].kind === 'dir') {
      const only = child.children[0]
      child = { ...only, name: `${child.name}/${only.name}` }
    }
    children[i] = child
    mergeSingleFolderChains(child)
  }
}

/** The folder part of a file path: "src/utils/date.ts" -> "src/utils". Top-level files give "". */
export function parentPath(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash === -1 ? '' : path.slice(0, slash)
}
