import { KINDS } from '../city/fileKinds.ts'
import { LANDMARKS } from '../city/landmarks.ts'
import type { Building, CityLayout, District } from '../city/layout.ts'
import type { RailLine, Station } from '../city/rail.ts'
import { SECTOR_KINDS } from '../city/sectors.ts'
import { formatBytes, plural } from '../format.ts'
import type { TooltipContent } from './Tooltip.tsx'

/** What the label at the mouse says about a building, a folder, a train line or a station. Every fact gets a line of its own. */

/** "app.py", then "Code file in web", then "Approximately 120 lines of Python". */
export function buildingTooltip(building: Building, { sectors }: Pick<CityLayout, 'sectors'>): TooltipContent {
  const { landmark, language, lines, sector } = building
  const what = landmark ? `${LANDMARKS[landmark].file} (${LANDMARKS[landmark].label.toLowerCase()})` : KINDS[building.kind].one
  const where = sector === null || !sectors[sector] ? '' : ` in ${sectors[sector].name}`
  // Height is lines of code, so that is the number to show. Pictures have none.
  const size = lines === null ? formatBytes(building.sizeBytes) : `Approximately ${plural(lines, 'line')}${language.name === 'Other' ? '' : ` of ${language.name}`}`
  return { title: building.name, lines: [what + where, size], color: language.color }
}

/** "services/api/", then "Service with 45 files", then "Total size: 1.2 MB". */
export function folderTooltip(folder: District, { sectors }: Pick<CityLayout, 'sectors'>): TooltipContent {
  const sector = folder.isSector && folder.sector !== null ? sectors[folder.sector] : undefined
  const files = plural(folder.fileCount, 'file')
  return {
    title: folder.level === 0 ? folder.name : `${folder.path}/`,
    lines: [
      sector ? `${SECTOR_KINDS[sector.kind].one} with ${files}` : files,
      ...(!sector && folder.zone ? [`Most files: ${KINDS[folder.zone].label.toLowerCase()}`] : []),
      `Total size: ${formatBytes(folder.sizeBytes)}`,
    ],
    color: sector?.color,
    outline: true,
  }
}

/** "web", "web and api", "web, api and 3 more". */
function namesOf(names: readonly string[]): string {
  if (names.length <= 3) return names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
}

/** A track: "web imports ui", then "Train line for 8 imports". A station: "ui station", then where its trains come from and go to. */
export function railTooltip(about: RailLine | Station): TooltipContent {
  if (!('stop' in about)) return { title: `${about.from.name} imports ${about.to.name}`, lines: [`Train line for ${plural(about.trips.length, 'import')}`] }
  const { stop, arriving, leaving } = about
  return {
    title: `${stop.name} station`,
    lines: [
      ...(arriving.length > 0 ? [`Trains come from ${namesOf(arriving.map(({ from }) => from.name))}`] : []),
      ...(leaving.length > 0 ? [`Trains go to ${namesOf(leaving.map(({ to }) => to.name))}`] : []),
    ],
  }
}
