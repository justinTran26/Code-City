import type { CityPick } from './City.tsx'

/** Do both point at the same building or folder? */
export function samePick(a: CityPick | null, b: CityPick | null): boolean {
  return a === b || (a !== null && b !== null && a.kind === b.kind && a.index === b.index)
}

/**
 * The picks that get a mark in the city: the one that is selected, and those
 * before it whose marks still fade out. Each building or folder is in the list
 * once, also when someone closes it and selects it again before its mark is gone.
 */
export function markedPicks(before: readonly CityPick[], selected: CityPick | null): CityPick[] {
  const all = selected ? [...before, selected] : [...before]
  return all.filter((pick, i) => !all.slice(i + 1).some((later) => samePick(pick, later)))
}
