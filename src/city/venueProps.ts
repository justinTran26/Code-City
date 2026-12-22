import { PICTURE_SIGN_HEIGHT, type PictureSign } from './pictureSigns.ts'
import { copiesOf } from './copies.ts'
import type { Building, CityLayout } from './layout.ts'
import { mascotOf } from './mascots.ts'
import type { Prop } from './props.ts'
import { VENUES, venueMatch, venuesOf, type VenueKind } from './venues.ts'
import { FRONT_HEIGHT, type FullVenue } from './venueShapes.ts'

/**
 * Where the picture signs stand and how big they are, and with them the shop fronts
 * and the rooftop figures of the few venues that have more than a sign.
 */

/** A sign is never wider than this, however wide its building is. */
const WIDEST_SIGN = 4.4
/** A front never gets wider than this, however wide its building is. */
const WIDEST_FRONT = 5
/** A front at street level is at most this share of its building's height: it is the ground floor, not the building. */
const FRONT_SHARE = 0.45
/** A building too low to take a front at least this share of its width carries the venue on its roof instead. */
const NARROWEST_FRONT = 0.5
/** With more signs than this, the rest show no file name, because each name needs its own room on the picture. */
const MOST_NAMES = 120

function boardFor(building: Building, venue: VenueKind): PictureSign {
  const match = venueMatch(building.path)
  return { picture: venue, shown: match?.shown ?? building.name, word: match?.word }
}

/** Does a character stand on the roof? A ghost does not: it hovers over the sign. */
function hasMascot(building: Building): boolean {
  const mascot = mascotOf(building.path)
  return mascot !== null && mascot !== 'ghost'
}

/** Along the front edge of a roof, in the middle of a lawn, or on the street beside a picture. */
function placeBoard(building: Building, board: PictureSign, shared = hasMascot(building)): Prop {
  const base = { kind: 'pictureSign' as const, building: building.index, turn: 0, board }
  const { x, z, width, depth } = building
  if (building.kind === 'asset') {
    // An image file is a billboard already, with the picture of the file. The sign stands at its corner, so that both can be seen.
    const size = Math.min(Math.max(width * 0.36, 0.6), 2.6)
    return { ...base, x: x - width / 2 + size * 0.4, z: z + depth / 2 + size * 0.2, onRoof: false, y: building.baseY, size }
  }
  if (building.kind === 'docs') {
    const size = Math.min(Math.max(Math.min(width * 0.56, depth * 1.1), 0.6), WIDEST_SIGN)
    return { ...base, x, z, onRoof: true, y: 0, size }
  }
  // With a character on the same roof, the sign moves over to make room for it.
  const size = Math.min(Math.max(Math.min(width * (shared ? 0.62 : 0.78), depth * 2), 0.5), WIDEST_SIGN)
  const aside = shared ? Math.max(width / 2 - size / 2 - width * 0.04, 0) : 0
  return { ...base, x: x - aside, z: z + depth / 2 - Math.min(size * 0.09, depth / 2), onRoof: true, y: 0, size }
}

function placeVenue(building: Building, venue: VenueKind): Prop[] {
  const board = boardFor(building, venue)
  if (!VENUES[venue].full) return [placeBoard(building, board)]

  const base = { building: building.index, x: building.x, turn: 0 }
  const front = `${venue as FullVenue}-front` as const
  const figure = `${venue as FullVenue}-figure` as const
  const widest = Math.min(building.width, WIDEST_FRONT)
  const wide = Math.min(widest, (building.height * FRONT_SHARE) / FRONT_HEIGHT)
  const wallAt = building.z + building.depth / 2
  if (building.kind !== 'docs' && wide >= widest * NARROWEST_FRONT) {
    // The front stands on the street against the front wall. On the roof the figure stands beside the sign, if there is no mascot there.
    const size = Math.min(building.width * 0.34, building.depth, 1.9)
    const pieces: Prop[] = [{ ...base, kind: front, onRoof: false, y: building.baseY, z: wallAt, size: wide }, placeBoard(building, board, true)]
    if (!hasMascot(building)) pieces.push({ ...base, kind: figure, onRoof: true, y: 0, x: building.x + building.width * 0.32, z: wallAt - Math.min(size * 0.3, building.depth / 2), size })
    return pieces
  }
  // Too low for that: the front stands on top, as a small pavilion with the sign on its own roof.
  const size = Math.min(Math.max(Math.min(building.width, building.depth * 1.6) * 0.62, 0.3), WIDEST_FRONT)
  const z = building.z - size * 0.12
  return [
    { ...base, kind: front, onRoof: true, y: 0, z, size },
    { ...base, kind: 'pictureSign', board, onRoof: true, y: FRONT_HEIGHT * size, z: z + size * 0.06, size: size * 0.9 },
  ]
}

const HEIGHT_OF = { front: FRONT_HEIGHT, figure: 0.9, pictureSign: PICTURE_SIGN_HEIGHT }

/** How high a piece reaches above the roof. */
function topOf(piece: Prop): number {
  if (!piece.onRoof) return 0
  const kind = piece.kind === 'pictureSign' ? 'pictureSign' : piece.kind.endsWith('-front') ? 'front' : 'figure'
  return piece.y + HEIGHT_OF[kind] * piece.size
}

export type Dressing = {
  pieces: Prop[]
  /** How high they reach above the roof, in city units. */
  top: number
}

function dress(layout: CityLayout): Map<number, Dressing> {
  const { buildings } = layout
  const dressed = new Map<number, Dressing>()
  const add = (index: number, pieces: Prop[]) => {
    const all = [...(dressed.get(index)?.pieces ?? []), ...pieces]
    dressed.set(index, { pieces: all, top: Math.max(...all.map(topOf)) })
  }
  for (const [index, venue] of venuesOf(buildings)) add(index, placeVenue(buildings[index], venue))
  for (const [index, { original }] of copiesOf(buildings)) {
    const name = original === null ? 'another file' : buildings[original].name
    const board: PictureSign = { picture: 'copy', shown: `of ${name}`, word: original === null ? undefined : [3, 3 + name.length] }
    const piece = placeBoard(buildings[index], board)
    // It goes on top of the sign that is there already, if there is one.
    const taken = dressed.get(index)?.top ?? 0
    add(index, [taken > 0 && piece.onRoof ? { ...piece, y: taken } : piece])
  }
  let named = 0
  for (const { pieces } of dressed.values()) {
    for (const piece of pieces) {
      if (piece.board && ++named > MOST_NAMES) piece.board = { ...piece.board, shown: '', word: undefined }
    }
  }
  return dressed
}

const dressedFor = new WeakMap<CityLayout, Map<number, Dressing>>()

/** The signs, fronts and figures of every building that has any, by its index. Worked out once per city. */
export function dressingOf(layout: CityLayout): Map<number, Dressing> {
  let dressed = dressedFor.get(layout)
  if (!dressed) {
    dressed = dress(layout)
    dressedFor.set(layout, dressed)
  }
  return dressed
}
