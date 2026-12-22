import { dependencyFolderOf } from './mascots.ts'

/**
 * Easter egg: a .gitignore file lists the files that Git must not see. So its
 * house is not quite there either: only a dotted outline, with a sign that
 * says there is nothing to see.
 *
 * Its box is not drawn, like that of a landmark (see City.tsx), and the outline
 * is a prop (see props.ts). It still counts as a config file in the legend.
 */

export const DOTTED_HOUSE = {
  label: 'Nothing to see here',
  why: 'A .gitignore file tells Git which files to ignore. Thus its house is only a dotted outline.',
  drawnAs: 'a house that is only a dotted outline',
  /** Height of the house, when its side is 1. */
  tall: 0.9,
  /** Its side, as a share of the lot. */
  fill: 0.72,
}

export function isDottedHouse(path: string): boolean {
  return path.slice(path.lastIndexOf('/') + 1) === '.gitignore' && !dependencyFolderOf(path)
}
