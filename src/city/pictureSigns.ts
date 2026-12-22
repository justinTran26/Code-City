import type { BufferGeometry } from 'three'
import { PICTURES, type PictureKind } from './signPictures.ts'
import { box } from './shapeParts.ts'
import { paintAtlas, withPicture, type SignAtlas } from './textSigns.ts'
import { VENUES } from './venues.ts'

/**
 * The big signs with a picture: "POLICE" on SECURITY.md, "HOSPITAL" on health.py,
 * "COPY" on a copied file. Each has a big picture, the name, and below that the
 * name of the file, with the word that brought the sign here lit up. So nobody
 * has to guess what a sign is, or why this file has it.
 */

export type PictureSign = {
  picture: PictureKind
  /** The name of the file, or a few words in its place. */
  shown: string
  /** The part of it to light up. */
  word?: readonly [from: number, to: number]
}

type Look = { paint: string; ink: string; band: string }

const LOOKS: Record<PictureKind, Look> = {
  police: { paint: '#1d4ed8', ink: '#ffffff', band: '#0b1b4d' },
  fire: { paint: '#c81e1e', ink: '#ffffff', band: '#4a0a0a' },
  hospital: { paint: '#ffffff', ink: '#b91c1c', band: '#7f1212' },
  station: { paint: '#0f5f73', ink: '#ffffff', band: '#062b35' },
  grocery: { paint: '#15803d', ink: '#ffffff', band: '#073b1b' },
  cinema: { paint: '#4c1d95', ink: '#ffffff', band: '#1f0b45' },
  school: { paint: '#ffc21a', ink: '#1b1408', band: '#1b1408' },
  museum: { paint: '#f1e6cf', ink: '#4a3520', band: '#3b2a19' },
  post: { paint: '#2f7fd6', ink: '#ffffff', band: '#0c2c54' },
  bank: { paint: '#14532d', ink: '#ffe08a', band: '#07260f' },
  embassy: { paint: '#ffffff', ink: '#1e3a8a', band: '#14275e' },
  clock: { paint: '#334155', ink: '#ffffff', band: '#0f172a' },
  lighthouse: { paint: '#12315c', ink: '#ffffff', band: '#07162e' },
  lab: { paint: '#f0fdf4', ink: '#166534', band: '#0b3d20' },
  checkpoint: { paint: '#27303f', ink: '#ffffff', band: '#0b0f17' },
  copy: { paint: '#e8edf6', ink: '#1d2433', band: '#1d2433' },
}
const FRAME = '#e8edf6'
const FILE_NAME = '#dfe7f7'
const LIT_WORD = '#ffd84d'

/** The board is one unit wide. */
const BOARD_TALL = 0.5
const BOARD_FROM = 0.13
const BOARD_DEEP = 0.05
export const PICTURE_SIGN_HEIGHT = BOARD_FROM + BOARD_TALL + 0.045

/** A board on two feet, with a walkway below it and a row of lamps on top, as on a real roof. Both sides show the same picture. */
export function buildPictureSign(): BufferGeometry {
  const steel = '#8a94a8'
  const board = box(1, BOARD_TALL, BOARD_DEEP, '#ffffff', 0, BOARD_FROM, 0)
  const feet = [-0.34, 0.34].flatMap((x) => [box(0.045, BOARD_FROM + 0.02, 0.045, steel, x, 0, 0), box(0.045, 0.025, 0.17, steel, x, 0, 0)])
  const walkway = box(0.94, 0.02, 0.13, steel, 0, BOARD_FROM - 0.035, 0)
  const lamps = [-0.3, 0, 0.3].map((x) => box(0.16, 0.022, 0.1, '#fff1c2', x, BOARD_FROM + BOARD_TALL + 0.004, 0))
  return withPicture(board, [...feet, walkway], lamps, { from: BOARD_FROM, tall: BOARD_TALL })
}

// One sign's place in the picture, in pixels. They get less room if there are many of them.
const CELL_WIDE = 512
const CELL_TALL = 256
const SHARP_UP_TO = 32

export function paintPictureSigns(boards: readonly PictureSign[]): SignAtlas {
  const keyOf = ({ picture, shown, word }: PictureSign) => `${picture}:${shown}:${word?.join()}`
  const scale = new Set(boards.map(keyOf)).size <= SHARP_UP_TO ? 1 : 0.5
  return paintAtlas(boards, keyOf, { wide: CELL_WIDE * scale, tall: CELL_TALL * scale }, (context, board) => {
    context.scale(scale, scale)
    paintPictureSign(context, board)
  })
}

const NAME_FONT = (size: number) => `900 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
const FILE_FONT = (size: number) => `700 ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`

const EDGE = 10
const BAND_TALL = 66
const PICTURE = 148
const PICTURE_LEFT = 32
const NAME_LEFT = PICTURE_LEFT + PICTURE + 26
const NAME_WIDE = CELL_WIDE - NAME_LEFT - EDGE - 18

export function paintPictureSign(context: CanvasRenderingContext2D, { picture, shown, word }: PictureSign): void {
  const { paint, ink, band } = LOOKS[picture]
  const bandTop = CELL_TALL - EDGE - BAND_TALL
  const middle = (EDGE + bandTop) / 2
  context.fillStyle = FRAME
  context.fillRect(0, 0, CELL_WIDE, CELL_TALL)
  context.fillStyle = paint
  context.fillRect(EDGE, EDGE, CELL_WIDE - EDGE * 2, CELL_TALL - EDGE * 2)
  context.fillStyle = band
  context.fillRect(EDGE, bandTop, CELL_WIDE - EDGE * 2, BAND_TALL)

  context.save()
  context.translate(PICTURE_LEFT, middle - PICTURE / 2)
  context.scale(PICTURE / 100, PICTURE / 100)
  PICTURES[picture](context)
  context.restore()

  // The name, as big as fits.
  const lines = picture === 'copy' ? ['COPY'] : VENUES[picture].board
  context.textBaseline = 'middle'
  context.textAlign = 'center'
  context.fillStyle = ink
  let size = lines.length === 1 ? 104 : 76
  for (; size > 24; size -= 2) {
    context.font = NAME_FONT(size)
    if (lines.every((line) => context.measureText(line).width <= NAME_WIDE)) break
  }
  lines.forEach((line, index) => {
    const y = middle + (index - (lines.length - 1) / 2) * size * 0.98
    context.fillText(line, NAME_LEFT + NAME_WIDE / 2, y + size * 0.04)
  })

  // The name of the file. Its middle letters go if it is far too long, but never the word that counts.
  const room = CELL_WIDE - EDGE * 2 - 36
  const { text, from, to } = shorten(shown, word)
  size = 46
  for (; size > 18; size -= 1) {
    context.font = FILE_FONT(size)
    if (context.measureText(text).width <= room) break
  }
  context.textAlign = 'left'
  let x = (CELL_WIDE - context.measureText(text).width) / 2
  for (const [part, color] of [
    [text.slice(0, from), FILE_NAME],
    [text.slice(from, to), LIT_WORD],
    [text.slice(to), FILE_NAME],
  ]) {
    context.fillStyle = color
    context.fillText(part, x, bandTop + BAND_TALL / 2 + 2)
    x += context.measureText(part).width
  }
}

const LONGEST = 30

/** Cuts a long file name down to what fits on a board. The lit word stays whole. */
export function shorten(shown: string, [from, to]: readonly [number, number] = [0, 0]): { text: string; from: number; to: number } {
  if (shown.length <= LONGEST) return { text: shown, from, to }
  const spare = LONGEST - (to - from) - 2
  // As much as fits around the word, and a little more after it, where the ending is.
  let start = Math.max(0, from - Math.floor(spare / 2))
  const end = Math.min(shown.length, start + LONGEST - 1)
  start = Math.max(0, end - (LONGEST - 1))
  const before = start > 0 ? '…' : ''
  const after = end < shown.length ? '…' : ''
  return { text: before + shown.slice(start, end) + after, from: from - start + before.length, to: to - start + before.length }
}

