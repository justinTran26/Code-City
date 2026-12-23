import type { Building } from './layout.ts'
import { dependencyFolderOf } from './mascots.ts'

/**
 * Easter egg: files whose name is the name of a copy ("Button copy.tsx",
 * "final_v2.js", "config.yml.bak") get a sign that says "COPY" and of what.
 *
 * Some names say it outright. Others only might: "ButtonCopy.tsx" can be the
 * button that copies, and "api_v2.py" can be a new version on purpose. Those
 * count only when the file they would be a copy of is in the same folder.
 */

export const COPIER = {
  label: 'A "COPY" sign',
  why: 'The file has the name of a copy.',
}

/** "Button copy.tsx", "Button copy 2.tsx", "Button - Copy (3).tsx", "Copy of Button.tsx", "Button (1).tsx" */
const SURE: RegExp[] = [/^copy of (.+)$/i, /^(.+?)(?: -)? copy(?: ?\(?\d+\)?)?$/i, /^(.+?) ?\(\d+\)$/]
/** "final_v2", "report-final-2", "slides_final_final". A number counts as one piece: in smaller pieces, a long one takes years to check. A year ("cup-final-2022") is not the number of a copy. */
const FINAL = /^(?:(.+)[ _-])?final(?:[ _-]?v?\d{1,2}(?!\d)|[ _-]?(?:final|copy))+$/i
/** "Button-copy", "Button_copy2", "ButtonCopy", "Button_v2", "ButtonFinal", "Button.backup" */
const PERHAPS: RegExp[] = [
  /^(.+)[ _.-](?:(?:copy|final|backup|dup|duplicate)[ _-]?\d*|v[2-5])$/i,
  // Not V8, which is a JavaScript engine.
  /^(.+[a-z0-9])(?:(?:Copy|Final|Backup|Duplicate)\d*|V[2-5])$/,
]
const BACKUP_ENDING = /^(.+\.[a-z0-9]+)(?:\.(?:bak|orig|backup|copy)|~)$/i

/**
 * What a file is a copy of, going by its name. Null when the name is not that
 * of a copy, and "" when it is but does not say of what ("final_v2.js").
 * `beside` holds the names of the files in the same folder.
 */
export function copiedFrom(name: string, beside: ReadonlySet<string>): string | null {
  const kept = BACKUP_ENDING.exec(name)
  if (kept) return kept[1]
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const ending = dot > 0 ? name.slice(dot) : ''
  for (const pattern of SURE) {
    const match = pattern.exec(stem)
    if (match) return match[1] + ending
  }
  const final = FINAL.exec(stem)
  if (final) return final[1] ? final[1] + ending : ''
  for (const pattern of PERHAPS) {
    const match = pattern.exec(stem)
    if (match && beside.has(match[1] + ending)) return match[1] + ending
  }
  return null
}

/** The building of the original, or null when it is not in the repo. */
export type Copy = { original: number | null }

/** Every building that gets the sign. Tests and warehouses have no room for one. */
export function findCopies(buildings: readonly Building[]): Map<number, Copy> {
  const folders = new Map<string, Map<string, number>>()
  for (const { path, name, index } of buildings) {
    const folder = path.slice(0, path.length - name.length)
    if (!folders.has(folder)) folders.set(folder, new Map())
    folders.get(folder)!.set(name, index)
  }
  const nameSets = new Map([...folders].map(([folder, files]) => [folder, new Set(files.keys())]))
  const copies = new Map<number, Copy>()
  for (const { path, name, index, kind, landmark } of buildings) {
    if (landmark || kind === 'test' || kind === 'generated' || dependencyFolderOf(path)) continue
    const folder = path.slice(0, path.length - name.length)
    const original = copiedFrom(name, nameSets.get(folder)!)
    if (original !== null) copies.set(index, { original: folders.get(folder)!.get(original) ?? null })
  }
  return copies
}

const foundFor = new WeakMap<readonly Building[], Map<number, Copy>>()

/** `findCopies`, worked out once per city. */
export function copiesOf(buildings: readonly Building[]): Map<number, Copy> {
  let found = foundFor.get(buildings)
  if (!found) {
    found = findCopies(buildings)
    foundFor.set(buildings, found)
  }
  return found
}
