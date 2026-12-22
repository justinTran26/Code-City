import type { VenueKind } from './venues.ts'

/**
 * The picture on each sign, painted on a canvas in a square of 100 by 100.
 * A picture has to be clear when it is only 20 pixels wide on the screen. So
 * each is one thing that everybody knows, in two or three flat colors, without
 * small details.
 */

type Paint = CanvasRenderingContext2D
export type PictureKind = VenueKind | 'copy'

const WHITE = '#ffffff'
const DARK = '#141821'
const RED = '#dc2626'
const BLUE = '#2563eb'
const GOLD = '#ffc533'
const STEEL = '#94a3b8'

function box(c: Paint, color: string, x: number, y: number, width: number, height: number, round = 0) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, width, height, round)
  c.fill()
}

function disc(c: Paint, color: string, x: number, y: number, radius: number) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.fill()
}

function shape(c: Paint, color: string, points: readonly (readonly [x: number, y: number])[]) {
  c.fillStyle = color
  c.beginPath()
  points.forEach(([x, y], index) => (index === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
  c.closePath()
  c.fill()
}

function line(c: Paint, color: string, thick: number, ...points: (readonly [x: number, y: number])[]) {
  c.strokeStyle = color
  c.lineWidth = thick
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  points.forEach(([x, y], index) => (index === 0 ? c.moveTo(x, y) : c.lineTo(x, y)))
  c.stroke()
}

function star(c: Paint, color: string, x: number, y: number, radius: number) {
  const points = Array.from({ length: 10 }, (_, corner) => {
    const reach = corner % 2 ? radius * 0.42 : radius
    const angle = (corner * Math.PI) / 5 - Math.PI / 2
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as const
  })
  shape(c, color, points)
}

/** A path of curves, written the way SVG writes it. */
function curve(c: Paint, color: string, path: string) {
  c.fillStyle = color
  c.fill(new Path2D(path))
}

export const PICTURES: Record<PictureKind, (c: Paint) => void> = {
  // The roof of a police car, red and blue, over a gold badge with a star.
  police: (c) => {
    box(c, RED, 14, 4, 34, 15, 5)
    box(c, '#60a5fa', 52, 4, 34, 15, 5)
    box(c, STEEL, 10, 19, 80, 6, 2)
    curve(c, GOLD, 'M50 30 C60 37 72 39 84 38 C86 66 74 88 50 99 C26 88 14 66 16 38 C28 39 40 37 50 30 Z')
    curve(c, '#1e3a8a', 'M50 38 C59 43 68 45 77 45 C78 66 69 82 50 91 C31 82 22 66 23 45 C32 45 41 43 50 38 Z')
    star(c, GOLD, 50, 64, 21)
  },
  // A flame.
  fire: (c) => {
    curve(c, '#ff9f1c', 'M52 2 C58 22 84 34 84 64 C84 84 69 98 50 98 C31 98 16 84 16 64 C16 50 24 42 28 30 C34 34 37 40 38 46 C46 36 52 22 52 2 Z')
    curve(c, '#ffe066', 'M51 46 C56 58 67 64 67 78 C67 90 59 97 50 97 C41 97 33 90 33 78 C33 70 38 66 41 60 C44 62 46 65 46 68 C50 62 52 55 51 46 Z')
  },
  // The red cross.
  hospital: (c) => {
    box(c, RED, 34, 6, 32, 88, 4)
    box(c, RED, 6, 34, 88, 32, 4)
  },
  // A train that comes toward you.
  station: (c) => {
    line(c, STEEL, 6, [30, 84], [16, 98])
    line(c, STEEL, 6, [70, 84], [84, 98])
    line(c, STEEL, 5, [22, 93], [78, 93])
    box(c, WHITE, 18, 4, 64, 78, 16)
    box(c, RED, 18, 52, 64, 14)
    box(c, '#0f2a4a', 27, 22, 46, 24, 6)
    box(c, '#0f2a4a', 38, 10, 24, 6, 3)
    disc(c, GOLD, 31, 73, 5.5)
    disc(c, GOLD, 69, 73, 5.5)
  },
  // A shopping cart with things in it.
  grocery: (c) => {
    disc(c, RED, 46, 27, 13)
    disc(c, '#ff9f1c', 68, 29, 12)
    line(c, WHITE, 8, [4, 14], [18, 14], [32, 68], [82, 68])
    shape(c, WHITE, [
      [22, 34],
      [96, 34],
      [84, 60],
      [29, 60],
    ])
    disc(c, WHITE, 38, 86, 9)
    disc(c, WHITE, 74, 86, 9)
  },
  // A clapperboard.
  cinema: (c) => {
    box(c, WHITE, 6, 44, 88, 52, 5)
    c.save()
    c.translate(8, 42)
    c.rotate(-0.24)
    box(c, WHITE, 0, -17, 88, 17, 3)
    for (const x of [8, 32, 56]) shape(c, DARK, [[x, 0], [x + 12, -17], [x + 24, -17], [x + 12, 0]])
    c.restore()
    shape(c, '#b91c1c', [
      [40, 54],
      [40, 86],
      [68, 70],
    ])
  },
  // A graduation cap.
  school: (c) => {
    curve(c, '#0f172a', 'M24 50 L76 50 L76 72 C64 84 36 84 24 72 Z')
    shape(c, '#1e293b', [
      [50, 18],
      [98, 42],
      [50, 66],
      [2, 42],
    ])
    line(c, RED, 5, [50, 42], [86, 48], [86, 74])
    disc(c, RED, 86, 78, 7)
  },
  // A building with columns.
  museum: (c) => {
    const stone = '#6b4f35'
    shape(c, stone, [
      [50, 6],
      [96, 34],
      [4, 34],
    ])
    for (const x of [14, 34, 54, 74]) box(c, stone, x, 40, 12, 38)
    box(c, stone, 6, 82, 88, 12, 2)
  },
  // An envelope with a red seal.
  post: (c) => {
    box(c, WHITE, 4, 18, 92, 64, 6)
    line(c, '#64748b', 5, [8, 24], [50, 56], [92, 24])
    disc(c, RED, 50, 57, 10)
  },
  // A gold coin.
  bank: (c) => {
    disc(c, '#b7791f', 50, 53, 45)
    disc(c, GOLD, 50, 49, 45)
    c.strokeStyle = '#b7791f'
    c.lineWidth = 4
    c.beginPath()
    c.arc(50, 49, 36, 0, Math.PI * 2)
    c.stroke()
    c.fillStyle = '#7a4d0b'
    c.font = '800 62px system-ui, -apple-system, "Segoe UI", Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('$', 50, 52)
  },
  // The globe that stands for a choice of language.
  embassy: (c) => {
    disc(c, BLUE, 50, 50, 46)
    c.strokeStyle = WHITE
    c.lineWidth = 5
    c.beginPath()
    c.ellipse(50, 50, 20, 46, 0, 0, Math.PI * 2)
    c.stroke()
    line(c, WHITE, 5, [50, 4], [50, 96])
    line(c, WHITE, 5, [4, 50], [96, 50])
    line(c, WHITE, 5, [12, 27], [88, 27])
    line(c, WHITE, 5, [12, 73], [88, 73])
  },
  // A clock.
  clock: (c) => {
    disc(c, GOLD, 50, 50, 47)
    disc(c, '#fffdf2', 50, 50, 38)
    for (const [x, y] of [
      [50, 18],
      [82, 50],
      [50, 82],
      [18, 50],
    ])
      disc(c, DARK, x, y, 4)
    line(c, DARK, 8, [50, 26], [50, 50], [68, 60])
  },
  // A lighthouse with its light on.
  lighthouse: (c) => {
    shape(c, '#ffe066', [
      [50, 22],
      [0, 4],
      [0, 40],
    ])
    shape(c, '#ffe066', [
      [50, 22],
      [100, 4],
      [100, 40],
    ])
    shape(c, RED, [
      [50, 0],
      [68, 13],
      [32, 13],
    ])
    box(c, '#fff8d6', 38, 13, 24, 17)
    box(c, DARK, 32, 30, 36, 6)
    const wall = (y: number) => 14 + ((y - 36) / 60) * 10
    for (const [top, color] of [[36, WHITE], [51, RED], [66, WHITE], [81, RED]] as const) {
      shape(c, color, [
        [50 - wall(top), top],
        [50 + wall(top), top],
        [50 + wall(top + 15), top + 15],
        [50 - wall(top + 15), top + 15],
      ])
    }
  },
  // A flask with something green in it.
  lab: (c) => {
    curve(c, '#d5f5e3', 'M36 6 L64 6 L64 36 L92 84 C96 92 92 98 84 98 L16 98 C8 98 4 92 8 84 L36 36 Z')
    curve(c, '#16a34a', 'M27 58 L73 58 L88 84 C90 90 88 93 83 93 L17 93 C12 93 10 90 12 84 Z')
    box(c, '#166534', 30, 2, 40, 9, 4)
    disc(c, '#d5f5e3', 40, 74, 6)
    disc(c, '#d5f5e3', 60, 82, 5)
    disc(c, '#d5f5e3', 56, 67, 4)
  },
  // A stop sign over a closed barrier.
  checkpoint: (c) => {
    const corner = (angle: number, radius: number) => [50 + Math.cos(angle) * radius, 34 + Math.sin(angle) * radius] as const
    const eight = (radius: number) => Array.from({ length: 8 }, (_, n) => corner(Math.PI / 8 + (n * Math.PI) / 4, radius))
    shape(c, WHITE, eight(34))
    shape(c, RED, eight(29))
    box(c, WHITE, 33, 28, 34, 12, 2)
    box(c, STEEL, 4, 68, 9, 30, 2)
    box(c, WHITE, 4, 72, 94, 15, 3)
    for (const x of [16, 44, 72]) shape(c, RED, [[x, 87], [x + 9, 72], [x + 22, 72], [x + 13, 87]])
  },
  // Two sheets of paper that are the same.
  copy: (c) => {
    const sheet = (x: number, y: number, paper: string) => {
      box(c, '#334155', x, y, 58, 70, 6)
      box(c, paper, x + 5, y + 5, 48, 60, 3)
      for (const row of [16, 29, 42]) box(c, '#64748b', x + 13, y + row, row === 42 ? 20 : 32, 6, 2)
    }
    sheet(6, 4, '#cbd5e1')
    sheet(36, 26, WHITE)
  },
}
