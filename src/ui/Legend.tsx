import { useMemo, useState } from 'react'
import { KINDS, SPECIAL_KINDS, type FileKind } from '../city/fileKinds.ts'
import type { CityFilter } from '../city/filter.ts'
import { LANDMARK_KINDS, LANDMARKS, type LandmarkKind } from '../city/landmarks.ts'
import type { LanguageStat, Sector } from '../city/layout.ts'
import { SECTOR_KINDS } from '../city/sectors.ts'
import { formatCount, plural } from '../format.ts'
import { BROWSER_READ_LIMIT } from '../imports/fetchImports.ts'
import { importsOf, VEHICLES, type ImportGraph, type Vehicle } from '../imports/graph.ts'
import type { ImportStatus } from '../useImports.ts'

type LegendProps = {
  languages: LanguageStat[]
  /** The repo's services and packages. Empty when the repo is a single project. */
  sectors: Sector[]
  /** Spotlight a sector and fly to it. */
  onPickSector: (sector: Sector) => void
  /** How many files of each kind the repo has. */
  kinds: Record<FileKind, number>
  /** How many of each landmark (library, courthouse, town hall...) the city has. */
  landmarks: Partial<Record<LandmarkKind, number>>
  /** Spotlight one sort of landmark and fly to the main one. */
  onPickLandmark: (landmark: LandmarkKind) => void
  /** What is spotlit at the moment, if anything. */
  filter: CityFilter | null
  /** Which part is open. None to begin with, so the city has the screen. */
  section: LegendSection | null
  onSection: (section: LegendSection | null) => void
  onToggle: (filter: CityFilter) => void
  /** Which files import which, and how far reading that has got. */
  graph: ImportGraph | null
  importStatus: ImportStatus | null
  /** How many train lines the city has, and how many of them it shows. */
  trainLines: { shown: number; total: number }
}

const COLLAPSED_COUNT = 8
const COLLAPSED_SECTORS = 6

export type LegendSection = 'sectors' | 'color' | 'shape' | 'landmarks' | 'traffic'

/** Which tab an active spotlight belongs to. */
function sectionOf(filter: CityFilter): LegendSection {
  if (filter.by === 'sector') return 'sectors'
  if (filter.by === 'language') return 'color'
  if (filter.by === 'kind') return 'shape'
  return 'landmarks'
}

/**
 * The legend: a thin row of five buttons, bottom left, in the order a
 * developer thinks about a repo. Each opens its part above the row, one at a
 * time, and a second click closes it again:
 *
 *   Sectors    the repo's services, apps and packages (a border and a name sign)
 *   Color      languages
 *   Shape      kinds of file: tests, docs, styles...
 *   Landmarks  the files everyone knows by name: README, LICENSE...
 *   Traffic    imports: each vehicle is one file importing another. Also what else
 *              the text of the files says: TODO notes, and files nobody imports
 *
 * Click any entry to spotlight it (the traffic entries only explain). Only
 * what the repo actually has is listed.
 */
export function Legend({
  languages,
  sectors,
  onPickSector,
  kinds,
  landmarks,
  onPickLandmark,
  filter,
  section,
  onSection,
  onToggle,
  graph,
  importStatus,
  trainLines,
}: LegendProps) {
  const [allLanguages, setAllLanguages] = useState(false)
  const [allSectors, setAllSectors] = useState(false)

  const activeSector = filter?.by === 'sector' ? filter.sector : null
  const activeLanguage = filter?.by === 'language' ? filter.name : null
  const activeKind = filter?.by === 'kind' ? filter.kind : null
  const activeLandmark = filter?.by === 'landmark' ? filter.landmark : null

  // Long lists are cut short, but never so the active entry is hidden.
  const shownSectors = allSectors || (activeSector ?? 0) >= COLLAPSED_SECTORS ? sectors : sectors.slice(0, COLLAPSED_SECTORS)
  const activePosition = languages.findIndex((stat) => stat.language.name === activeLanguage)
  const shownLanguages = allLanguages || activePosition >= COLLAPSED_COUNT ? languages : languages.slice(0, COLLAPSED_COUNT)
  const shownKinds = SPECIAL_KINDS.filter((kind) => kinds[kind] > 0)
  const shownLandmarks = LANDMARK_KINDS.filter((landmark) => (landmarks[landmark] ?? 0) > 0)

  // How many trips each kind of vehicle makes.
  const vehicleCounts = useMemo(() => {
    const counts: Record<Vehicle, number> = { car: 0, bus: 0, train: 0 }
    for (const trip of graph?.trips ?? []) counts[trip.vehicle] += 1
    return counts
  }, [graph])

  const roadworks = useMemo(() => graph?.todos.filter((notes) => notes > 0).length ?? 0, [graph])

  const tabs: { id: LegendSection; label: string; count: number | null; rule: string }[] = [
    { id: 'sectors', label: 'Sectors', count: sectors.length, rule: 'A pale border and a large name sign show one service, app or package.' },
    { id: 'color', label: 'Color', count: languages.length, rule: 'The color of a building shows the language of the file. Parks are the one exception. The grass is always green, and the edge of the park shows the language.' },
    { id: 'shape', label: 'Shape', count: shownKinds.length, rule: 'The shape of a building shows the type of file.' },
    { id: 'landmarks', label: 'Landmarks', count: shownLandmarks.length, rule: 'A special building shows a file that you know.' },
    { id: 'traffic', label: 'Traffic', count: null, rule: 'Each vehicle is one import. It goes from the file that imports to the file that it imports. A light beam on a roof shows where a trip starts and where it ends. Click a building to see only the traffic of that file.' },
  ]
  const open = tabs.find((tab) => tab.id === section)

  return (
    <aside
      className="legend"
      aria-label="Legend"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        // Keep this Escape from also closing the details panel.
        event.stopPropagation()
        onSection(null)
      }}
    >
      {open && (
        <div id="legend-panel" className="panel popover legend-panel">
          <p className="legend-rule">{open.rule}</p>
          <ul>
            {open.id === 'sectors' && (
              <>
                {sectors.length === 0 && (
                  <li className="legend-note" title="A sector is a folder with its own package.json, go.mod, Cargo.toml, Dockerfile or a similar file.">
                    This repo is a single project. It has no sectors.
                  </li>
                )}
                {shownSectors.map((sector) => (
                  <li key={sector.path}>
                    <button
                      type="button"
                      className="legend-item"
                      aria-pressed={sector.index === activeSector}
                      title={`${sector.path}. ${sector.manifest ? `This folder has its own ${sector.manifest}. ` : ''}Click to show only this ${SECTOR_KINDS[sector.kind].one.toLowerCase()}.`}
                      onClick={() => onPickSector(sector)}
                    >
                      <span className="swatch sector-swatch" style={{ borderColor: sector.color }} />
                      {sector.name}
                      <span className="dim">
                        {SECTOR_KINDS[sector.kind].one.toLowerCase()} with {plural(sector.fileCount, 'file')}
                      </span>
                    </button>
                  </li>
                ))}
                {sectors.length > COLLAPSED_SECTORS && (
                  <li>
                    <button type="button" className="legend-item" aria-expanded={allSectors} onClick={() => setAllSectors(!allSectors)}>
                      {shownSectors.length === sectors.length ? 'Show less' : `+${sectors.length - shownSectors.length} more`}
                    </button>
                  </li>
                )}
              </>
            )}

            {open.id === 'color' && (
              <>
                {shownLanguages.map(({ language, count }) => (
                  <li key={language.name}>
                    <button
                      type="button"
                      className="legend-item"
                      aria-pressed={language.name === activeLanguage}
                      title={`Click to show only ${language.name} files.`}
                      onClick={() => onToggle({ by: 'language', name: language.name })}
                    >
                      <span className="swatch" style={{ background: language.color }} />
                      {language.name}
                      <span className="dim">{plural(count, 'file')}</span>
                    </button>
                  </li>
                ))}
                {languages.length > COLLAPSED_COUNT && (
                  <li>
                    <button type="button" className="legend-item" aria-expanded={allLanguages} onClick={() => setAllLanguages(!allLanguages)}>
                      {shownLanguages.length === languages.length ? 'Show less' : `+${languages.length - shownLanguages.length} more`}
                    </button>
                  </li>
                )}
              </>
            )}

            {open.id === 'shape' && (
              <>
                {shownKinds.map((kind) => (
                  <li key={kind}>
                    <button
                      type="button"
                      className="legend-item"
                      aria-pressed={kind === activeKind}
                      title={`Each ${KINDS[kind].one.toLowerCase()} is a ${KINDS[kind].drawnAs}. Click to show only these files.`}
                      onClick={() => onToggle({ by: 'kind', kind })}
                    >
                      <KeyMark kind={kind} />
                      {KINDS[kind].label}
                      <span className="dim">{plural(kinds[kind], KINDS[kind].look)}</span>
                    </button>
                  </li>
                ))}
                {shownKinds.length === 0 && <li className="legend-note">All files here are usual code files. They are plain buildings.</li>}
              </>
            )}

            {open.id === 'landmarks' && (
              <>
                {shownLandmarks.map((landmark) => (
                  <li key={landmark}>
                    <button
                      type="button"
                      className="legend-item"
                      aria-pressed={landmark === activeLandmark}
                      title={`${LANDMARKS[landmark].why} Click to go to it.`}
                      onClick={() => onPickLandmark(landmark)}
                    >
                      <LandmarkMark kind={landmark} />
                      {LANDMARKS[landmark].file}
                      <span className="dim">{plural(landmarks[landmark] ?? 0, LANDMARKS[landmark].label.toLowerCase())}</span>
                    </button>
                  </li>
                ))}
                {shownLandmarks.length === 0 && <li className="legend-note">This repo has no README, license, manifest or similar file.</li>}
              </>
            )}

            {open.id === 'traffic' && (
              <>
                {VEHICLE_KINDS.map((vehicle) => (
                  <li key={vehicle} className="legend-item legend-fact">
                    <VehicleMark vehicle={vehicle} />
                    {VEHICLES[vehicle].label}
                    <span className="dim">{graph ? importsOf(vehicle, vehicleCounts[vehicle]) : VEHICLES[vehicle].many}</span>
                  </li>
                ))}
                {graph !== null && roadworks > 0 && (
                  <li className="legend-item legend-fact" title="Each sign shows the number of TODO and FIXME notes in the file.">
                    <ConeMark />
                    Cones
                    <span className="dim">{plural(roadworks, 'file')} {roadworks === 1 ? 'has' : 'have'} TODO notes</span>
                  </li>
                )}
                {graph !== null && (graph.unused?.length ?? 0) > 0 && (
                  <li className="legend-item legend-fact" title="The app did not find a file that imports or starts this file. It can be dead code.">
                    <GhostMark />
                    Ghost
                    <span className="dim">{plural(graph.unused!.length, 'file')} that no other file imports</span>
                  </li>
                )}
                <li className="legend-note" role="status">
                  {trafficStatus(graph, importStatus)}
                </li>
                {trainLines.total > trainLines.shown && (
                  <li className="legend-note">
                    The city shows the {trainLines.shown} busiest train lines of {formatCount(trainLines.total)}. Click a building to see the train lines of that file.
                  </li>
                )}
              </>
            )}
          </ul>
          {open.id === 'shape' && <p className="legend-rule">A higher building has more lines of code (approximate).</p>}
        </div>
      )}

      <div className="panel legend-tabs" data-covers role="group" aria-label="Parts of the legend">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={filter && sectionOf(filter) === tab.id ? 'legend-tab filtering' : 'legend-tab'}
            aria-expanded={tab.id === section}
            aria-controls="legend-panel"
            title={tab.rule}
            onClick={() => onSection(tab.id === section ? null : tab.id)}
          >
            {tab.label}
            {filter && sectionOf(filter) === tab.id && <span className="visually-hidden">(filter on)</span>}
          </button>
        ))}
        {filter && (
          <button type="button" className="legend-tab legend-clear" title="Show all buildings again" onClick={() => onToggle(filter)}>
            Show all
          </button>
        )}
      </div>
    </aside>
  )
}

const VEHICLE_KINDS: Vehicle[] = ['car', 'bus', 'train']

/** One line saying how much of the repo's imports the traffic shows. */
function trafficStatus(graph: ImportGraph | null, status: ImportStatus | null): string {
  if (status?.state === 'failed') return 'The app cannot read the files from GitHub. Thus the streets are empty.'
  if (!graph) {
    if (status?.state === 'reading' && status.total > 0) return `The app reads the imports: ${formatCount(status.read)} of ${plural(status.total, 'file')}. Then the traffic starts.`
    return 'The app reads the imports. Then the traffic starts.'
  }
  const found = `The app read ${graph.filesRead < graph.filesReadable ? `${formatCount(graph.filesRead)} of ` : ''}${plural(graph.filesReadable, 'source file')} and found ${plural(graph.trips.length, 'import')}.`
  if (status?.state === 'partial') return `The connection to GitHub stopped. ${found} Load the page again to read the other files.`
  if (graph.trips.length === 0) {
    return 'The app found no imports between files. Thus the streets are empty. The app reads JavaScript, TypeScript, Python, Go and CSS files.'
  }
  const largest = graph.filesReadable > BROWSER_READ_LIMIT && graph.filesRead < graph.filesReadable ? ' It reads the largest files first.' : ''
  return `${found}${largest} Point to a vehicle to see its import and its route.`
}

/** A tiny traffic cone, for the roadworks at files with TODO notes. */
function ConeMark() {
  return (
    <svg className="key-mark" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M6 1.5 H8 L10.6 11 H3.4 Z" fill="#ff7a1a" />
      <path d="M5 5.4 H9 L9.7 8 H4.3 Z" fill="#ffffff" />
      <rect x="1.8" y="10.8" width="10.4" height="1.8" rx="0.6" fill="#e85d04" />
    </svg>
  )
}

/** A tiny ghost, for the files that nobody uses. */
function GhostMark() {
  return (
    <svg className="key-mark" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2.5 12.5 V6.2 A4.5 4.7 0 0 1 11.5 6.2 V12.5 L10 11.2 L8.5 12.5 L7 11.2 L5.5 12.5 L4 11.2 Z" fill="#f4f6fb" />
      <rect x="4.7" y="5.2" width="1.5" height="2.3" rx="0.7" fill="#141821" />
      <rect x="7.8" y="5.2" width="1.5" height="2.3" rx="0.7" fill="#141821" />
    </svg>
  )
}

/** A tiny picture of each vehicle, in the pale neutral the vehicles themselves use. */
function VehicleMark({ vehicle }: { vehicle: Vehicle }) {
  return (
    <svg className="key-mark" viewBox="0 0 14 14" aria-hidden="true">
      {vehicle === 'car' && (
        <>
          <rect x="1.5" y="6" width="11" height="4" rx="1" fill="#aeb9d2" />
          <rect x="4" y="3.6" width="6" height="3" rx="0.8" fill="#aeb9d2" />
          <rect x="11.6" y="7" width="1.4" height="1.6" fill="#fff1d0" />
          <rect x="1" y="7" width="1.2" height="1.6" fill="#ff3b30" />
        </>
      )}
      {vehicle === 'bus' && (
        <>
          <rect x="0.8" y="3" width="12.4" height="8" rx="1" fill="#eef1f8" />
          <rect x="2" y="4.4" width="10" height="2.4" fill="#ffd58a" />
          <circle cx="4" cy="11.4" r="1.2" fill="#55607a" />
          <circle cx="10" cy="11.4" r="1.2" fill="#55607a" />
        </>
      )}
      {vehicle === 'train' && (
        <>
          <rect x="0.5" y="3" width="6.1" height="5.6" rx="1" fill="#f4f7fd" />
          <rect x="7.4" y="3" width="6.1" height="5.6" rx="1" fill="#f4f7fd" />
          <rect x="1.4" y="4.2" width="4.3" height="1.8" fill="#ffd58a" />
          <rect x="8.3" y="4.2" width="4.3" height="1.8" fill="#ffd58a" />
          <rect x="0" y="9.4" width="14" height="1.6" fill="#8b97b4" />
          <path d="M3 11 V13.6 M11 11 V13.6" stroke="#8b97b4" strokeWidth="1.2" />
        </>
      )}
    </svg>
  )
}

/** A tiny picture of each landmark building. */
function LandmarkMark({ kind }: { kind: LandmarkKind }) {
  return (
    <svg className="key-mark" viewBox="0 0 14 14" aria-hidden="true">
      {kind === 'library' && (
        <>
          <path d="M1 3.5 L7 5 L13 3.5 V11 L7 12.5 L1 11 Z" fill="#ffffff" />
          <path d="M1 3.5 L7 5 L13 3.5 V11 L7 12.5 L1 11 Z M7 5 V12.5" fill="none" stroke="#c0392b" strokeWidth="1.2" />
        </>
      )}
      {kind === 'court' && (
        <>
          <path d="M7 1 L13 5 H1 Z" fill="#f3f5fa" />
          <path d="M2.5 6 V11 M5.5 6 V11 M8.5 6 V11 M11.5 6 V11" stroke="#f3f5fa" strokeWidth="1.4" />
          <rect x="1" y="11.2" width="12" height="1.8" fill="#c3c8d4" />
        </>
      )}
      {kind === 'townhall' && (
        <>
          <rect x="1" y="8" width="12" height="5" fill="#b5533c" />
          <rect x="5" y="3" width="4" height="10" fill="#c9644a" />
          <path d="M4.4 3 L7 0.6 L9.6 3 Z" fill="#8d97a8" />
          <circle cx="7" cy="5.6" r="1.4" fill="#fff8e0" />
        </>
      )}
      {kind === 'vault' && (
        <>
          <path d="M4.2 6.5 V4.4 a2.8 2.8 0 0 1 5.6 0 V6.5" fill="none" stroke="#d9dde6" strokeWidth="1.5" />
          <rect x="2.5" y="6.2" width="9" height="6.8" rx="1" fill="#f5c542" />
          <rect x="6.3" y="8.3" width="1.4" height="2.6" fill="#2c3547" />
        </>
      )}
      {kind === 'dock' && (
        <>
          <rect x="1" y="9" width="5.6" height="4" fill="#2496ed" />
          <rect x="7.4" y="9" width="5.6" height="4" fill="#ef4444" />
          <rect x="4.2" y="4.4" width="5.6" height="4" fill="#eab308" />
        </>
      )}
      {kind === 'factory' && (
        <>
          <path d="M1 13 V8 L5 5.5 V8 L9 5.5 V8 H13 V13 Z" fill="#9aa6ba" />
          <rect x="10" y="1.5" width="2.2" height="7" fill="#c9644a" />
        </>
      )}
      {kind === 'control' && (
        <>
          <rect x="1" y="1.5" width="12" height="11" rx="1" fill="#141b27" />
          <path d="M4 3.5 V10.5 M7 3.5 V10.5 M10 3.5 V10.5" stroke="#3a4458" strokeWidth="1.2" />
          <path d="M2.8 5 H5.2 M5.8 9 H8.2 M8.8 6.6 H11.2" stroke="#5eead4" strokeWidth="2.2" />
        </>
      )}
      {kind === 'gate' && (
        <>
          <path d="M1 13 V2.5 H13 V13 H9.5 V6.5 H4.5 V13 Z" fill="#e2b96a" />
          <path d="M7 12.8 V8.6 M5.6 10 L7 8.4 L8.4 10" fill="none" stroke="#22c55e" strokeWidth="1.3" />
        </>
      )}
    </svg>
  )
}

/** A tiny picture of each thing in the key, drawn to match how it looks in the city. */
function KeyMark({ kind }: { kind: FileKind }) {
  return (
    <svg className="key-mark" viewBox="0 0 14 14" aria-hidden="true">
      {kind === 'docs' && <rect x="1.5" y="2.5" width="11" height="9" rx="2" fill="#3f9b57" stroke="#256b3a" strokeWidth="1.5" />}
      {kind === 'test' && (
        <>
          <rect x="1" y="1" width="12" height="12" rx="1.5" fill="#f5b301" />
          <path d="M1 9 L9 1 H13 L1 13 Z M7 13 L13 7 V11 L11 13 Z" fill="#14161c" />
        </>
      )}
      {kind === 'style' && (
        <>
          <rect x="1" y="1" width="6" height="7" fill="#ff3d94" />
          <rect x="7" y="1" width="6" height="4" fill="#ffcc1a" />
          <rect x="7" y="5" width="6" height="8" fill="#1ac7f2" />
          <rect x="1" y="8" width="6" height="5" fill="#f2f2e6" />
        </>
      )}
      {kind === 'util' && (
        <>
          <path d="M7 1 V13 M4.6 13 L7 2 L9.4 13" fill="none" stroke="#c3cee0" strokeWidth="1.2" />
          <path d="M1.5 4.6 H12.5 M3 8 H11" stroke="#c3cee0" strokeWidth="1.3" />
          <path d="M2 4.6 V6.8 M12 4.6 V6.8 M3.6 8 V10 M10.4 8 V10" stroke="#38bdf8" strokeWidth="1.5" />
        </>
      )}
      {kind === 'tool' && (
        <>
          <path d="M3 12.5 L9.6 3.6" stroke="#ff8a2b" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M7.6 1.4 L12.4 5 L11 6.9 L6.2 3.3 Z" fill="#e8ecf5" />
          <path d="M11 12.5 L5 4.2" stroke="#e8ecf5" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M3.3 4.6 A2.3 2.3 0 1 1 6.6 2.2" fill="none" stroke="#e8ecf5" strokeWidth="1.5" />
        </>
      )}
      {kind === 'config' && (
        <>
          <rect x="1" y="1.5" width="12" height="11" rx="1.5" fill="#1f2937" stroke="#5eead4" strokeWidth="1" />
          <path d="M4 3.5 V10.5 M7 3.5 V10.5 M10 3.5 V10.5" stroke="#0b0f17" strokeWidth="1.2" />
          <path d="M2.8 5 H5.2 M5.8 9 H8.2 M8.8 6.6 H11.2" stroke="#5eead4" strokeWidth="2" />
        </>
      )}
      {kind === 'example' && (
        <>
          <rect x="2.5" y="6" width="9" height="7" fill="#f3ead2" stroke="#ffffff" strokeWidth="1.2" />
          <path d="M3.2 6 V1" stroke="#ffffff" strokeWidth="1.2" />
          <path d="M3.8 1 L9 2.4 L3.8 3.8 Z" fill="#ff4d5e" />
        </>
      )}
      {kind === 'asset' && (
        <>
          <rect x="1" y="2" width="12" height="10" rx="1" fill="#e6e9ef" />
          <rect x="2.5" y="3.5" width="9" height="7" fill="#f06ba8" />
          <path d="M2.5 10.5 L6 6 L8.5 9 L9.8 7.6 L11.5 10.5 Z" fill="#7a2f52" />
          <circle cx="9.4" cy="5.4" r="1" fill="#fff1b8" />
        </>
      )}
      {kind === 'generated' && (
        <>
          <rect x="1" y="4" width="12" height="8" rx="1" fill="#5b6880" />
          <rect x="1" y="4" width="12" height="2.6" rx="1" fill="#d6ac4c" />
        </>
      )}
    </svg>
  )
}
