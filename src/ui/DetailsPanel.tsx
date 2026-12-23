import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { findDistrict, type CityModel } from '../city/buildCity.ts'
import type { CityPick } from '../city/City.tsx'
import { DOTTED_HOUSE } from '../city/dottedHouse.ts'
import { eggsOf } from '../city/eggs.ts'
import { isTower, KINDS, SPECIAL_KINDS, type FileKind } from '../city/fileKinds.ts'
import { LANDMARKS } from '../city/landmarks.ts'
import type { Building, District, LanguageStat } from '../city/layout.ts'
import { SECTOR_KINDS } from '../city/sectors.ts'
import { samePick } from '../city/picks.ts'
import { formatBytes, formatCount, formatShare, ordinal, plural, pluralOf } from '../format.ts'
import { importLanguageOf } from '../imports/extract.ts'
import type { ImportGraph } from '../imports/graph.ts'
import { BROWSER_READ_LIMIT } from '../imports/fetchImports.ts'
import { MAX_FOCUS_TRIPS } from '../city/fleet.ts'
import type { LoadedRepo } from '../types.ts'

type DetailsPanelProps = {
  city: CityModel
  repo: LoadedRepo
  /** Which files import which. Null until that has been read. */
  graph: ImportGraph | null
  /** It is Friday, so the rockets stay down. */
  friday: boolean
  selected: CityPick
  onSelect: (pick: CityPick, options?: { fly?: boolean }) => void
  onFly: (pick: CityPick) => void
  onClose: () => void
  /** It was closed, and is sliding away. */
  leaving: boolean
}

/** Side panel with the facts about the selected file or folder. */
export function DetailsPanel({ city, repo, graph, friday, selected, onSelect, onFly, onClose, leaving }: DetailsPanelProps) {
  const { buildings, districts } = city.layout

  // The panel stays when something else is picked, so it goes back to its top. A link in the panel that
  // picks something else goes away with the old details, and the keyboard must not go away with it.
  const panel = useRef<HTMLElement>(null)
  const pickedHere = useRef(false)
  const select: DetailsPanelProps['onSelect'] = (pick, options) => {
    pickedHere.current = !samePick(pick, selected)
    onSelect(pick, options)
  }
  useLayoutEffect(() => {
    panel.current?.scrollTo(0, 0)
    if (pickedHere.current) panel.current?.focus()
    pickedHere.current = false
  }, [selected.kind, selected.index])

  const building = selected.kind === 'file' ? buildings[selected.index] : undefined
  const district = selected.kind === 'dir' ? districts[selected.index] : undefined
  if (!building && !district) return null

  return (
    <aside ref={panel} className={leaving ? 'panel details leaving' : 'panel details'} data-covers={leaving ? undefined : ''} inert={leaving} tabIndex={-1} aria-label={building ? 'File details' : 'Folder details'}>
      <button type="button" className="close" aria-label="Close details" onClick={onClose}>
        ×
      </button>
      {building && <FileDetails city={city} repo={repo} graph={graph} friday={friday} building={building} onSelect={select} onFly={onFly} />}
      {district && <FolderDetails city={city} repo={repo} district={district} onSelect={select} onFly={onFly} />}
    </aside>
  )
}

type Actions = Pick<DetailsPanelProps, 'city' | 'repo' | 'onSelect' | 'onFly'>

function FileDetails({ city, repo, graph, friday, building, onSelect, onFly }: Actions & { building: Building; graph: ImportGraph | null; friday: boolean }) {
  const { layout, lengthRank } = city
  const withLines = useMemo(() => layout.buildings.filter((each) => each.lines !== null).length, [layout.buildings])
  const url = githubUrl(repo, 'blob', building.path)
  const sector = building.sector === null ? undefined : layout.sectors[building.sector]
  const eggs = eggsOf(building, layout, graph, friday)
  // TODO and FIXME notes in the comments of the file.
  const notes = graph?.todos[building.index] ?? 0
  // Parks, warehouses, billboards and landmarks are the same height whatever is inside them.
  const setsHeight = !building.landmark && isTower(building.kind)

  return (
    <>
      <div className="details-head">
        <p className="details-kind">
          <span className="swatch" style={{ background: building.language.color }} />
          {building.language.name === 'Other' ? 'File' : `${building.language.name} file`}
        </p>
        <h2>{building.name}</h2>
        <Breadcrumb city={city} repoName={repo.data.repo} folderPath={building.dir} onSelect={onSelect} />
      </div>

      <dl>
        {sector && (
          <>
            <dt>{SECTOR_KINDS[sector.kind].one}</dt>
            <dd>
              <button type="button" className="link sector-link" onClick={() => onSelect({ kind: 'dir', index: sector.district }, { fly: true })}>
                <span className="swatch sector-swatch" style={{ borderColor: sector.color }} />
                {sector.name}
              </button>
            </dd>
          </>
        )}
        {building.landmark && (
          <>
            <dt>Landmark</dt>
            <dd>
              {LANDMARKS[building.landmark].label}
              <br />
              <span className="dim">{LANDMARKS[building.landmark].why}</span>
            </dd>
          </>
        )}
        {eggs.map(({ label, why, about }) => (
          <Fragment key={label}>
            <dt>Easter egg</dt>
            <dd>
              {label}
              <br />
              <span className="dim">{why}</span>
              {about !== undefined && (
                <span className="dim">
                  {' '}
                  The original is{' '}
                  <button type="button" className="link" title={layout.buildings[about].path} onClick={() => onSelect({ kind: 'file', index: about }, { fly: true })}>
                    {layout.buildings[about].name}
                  </button>
                  .
                </span>
              )}
            </dd>
          </Fragment>
        ))}
        {notes > 0 && (
          <>
            <dt>TODO notes</dt>
            <dd>
              {formatCount(notes)}
              <span className="dim"> (see the cones in front)</span>
            </dd>
          </>
        )}
        {building.lines !== null && (
          <>
            <dt>Lines</dt>
            <dd title="GitHub gives the file size but not the number of lines. The app calculates the lines from the size and the language.">
              approximately {formatCount(building.lines)}
              {setsHeight && <span className="dim"> (this sets the height)</span>}
              <br />
              <span className="dim">
                {ordinal(lengthRank[building.index])} longest of {plural(withLines, 'file')}
              </span>
            </dd>
          </>
        )}
        <dt>Size</dt>
        <dd title={`${formatCount(building.sizeBytes)} bytes`}>
          {formatBytes(building.sizeBytes)}
          <span className="dim"> ({formatShare(layout.totalBytes > 0 ? building.sizeBytes / layout.totalBytes : 0)} of the repo)</span>
        </dd>
        {building.kind !== 'code' && !building.landmark && (
          <>
            <dt>Type</dt>
            <dd>
              {KINDS[building.kind].one}
              <span className="dim"> ({building.dotted ? DOTTED_HOUSE.drawnAs : `a ${KINDS[building.kind].drawnAs}`})</span>
            </dd>
          </>
        )}
      </dl>

      {/* Remounted for each file, so a long list opened for one file is not open for the next. */}
      <Connections key={building.index} city={city} graph={graph} building={building} onSelect={onSelect} />

      <div className="details-actions">
        {url && (
          <a className="button primary" href={url} target="_blank" rel="noreferrer">
            Open on GitHub
          </a>
        )}
        <button type="button" onClick={() => onFly({ kind: 'file', index: building.index })}>
          Go to it
        </button>
        <CopyButton text={building.path} />
      </div>
    </>
  )
}

/** How many files of each list are shown before "Show all". */
const CONNECTIONS_SHOWN = 3

/**
 * What the file imports and what imports it: the same trips the traffic is
 * making. While a file is selected only its own traffic is on the streets.
 */
function Connections({ city, graph, building, onSelect }: Pick<Actions, 'city' | 'onSelect'> & { graph: ImportGraph | null; building: Building }) {
  const [open, setOpen] = useState<'imports' | 'importedBy' | null>(null)
  if (!graph) return null
  const imports = graph.imports[building.index] ?? []
  const importedBy = graph.importedBy[building.index] ?? []
  const wasRead = graph.wasRead[building.index] === 1
  if (imports.length === 0 && importedBy.length === 0) {
    // A README importing nothing is not news. Only say so for files that could have imports.
    if (!importLanguageOf(building.path)) return null
    return (
      <p className="connections-note dim">
        {wasRead
          ? 'This file has no traffic. It does not import files from this repo, and no file imports it.'
          : `The app did not read the imports of this file.${graph.filesReadable > BROWSER_READ_LIMIT ? ` It reads only the ${BROWSER_READ_LIMIT} largest source files.` : ''}`}
      </p>
    )
  }

  const list = (which: 'imports' | 'importedBy', indexes: number[]) => {
    const shown = open === which ? indexes : indexes.slice(0, CONNECTIONS_SHOWN)
    return (
      <ul className="connections-list">
        {shown.map((index) => {
          const other = city.layout.buildings[index]
          return (
            <li key={index}>
              <button type="button" className="link" title={other.path} onClick={() => onSelect({ kind: 'file', index }, { fly: true })}>
                <span className="swatch" style={{ background: other.language.color }} />
                {other.name}
              </button>
            </li>
          )
        })}
        {indexes.length > shown.length && (
          <li>
            <button type="button" className="link dim" onClick={() => setOpen(which)}>
              Show all {formatCount(indexes.length)}
            </button>
          </li>
        )}
      </ul>
    )
  }

  const total = imports.length + importedBy.length
  return (
    <section className="connections" aria-label="Imports">
      <h3>Traffic to and from this file</h3>
      {wasRead ? (
        <p>
          <strong>Imports {plural(imports.length, 'file')}</strong>
        </p>
      ) : (
        <p className="dim">The app did not read the imports of this file.</p>
      )}
      {imports.length > 0 && list('imports', imports)}
      <p>
        <strong>Imported by {plural(importedBy.length, 'file')}</strong>
      </p>
      {importedBy.length > 0 && list('importedBy', importedBy)}
      <p className="dim">
        Each arc goes from the file that imports to the file that it imports.{total > MAX_FOCUS_TRIPS ? ` The city shows the first ${MAX_FOCUS_TRIPS} of ${formatCount(total)} imports.` : ''}
      </p>
    </section>
  )
}

function FolderDetails({ city, repo, district, onSelect, onFly }: Actions & { district: District }) {
  const { layout } = city
  const isRoot = district.level === 0
  const url = githubUrl(repo, 'tree', district.path)

  // Everything inside this folder, including sub-folders.
  const inside = useMemo(() => {
    const prefix = `${district.path}/`
    const files = isRoot ? layout.buildings : layout.buildings.filter((building) => building.path.startsWith(prefix))
    const longest = files
      .filter((file) => file.lines !== null)
      .sort((a, b) => (b.lines ?? 0) - (a.lines ?? 0))
      .slice(0, 5)
    const stats = new Map<string, LanguageStat>()
    for (const file of files) {
      const stat = stats.get(file.language.name)
      if (stat) stat.count += 1
      else stats.set(file.language.name, { language: file.language, count: 1, sizeBytes: 0 })
    }
    const languages = [...stats.values()].sort((a, b) => b.count - a.count)
    const kinds: Record<FileKind, number> = { code: 0, test: 0, docs: 0, style: 0, util: 0, tool: 0, config: 0, example: 0, generated: 0, asset: 0 }
    // Counted the way the legend counts: by what is drawn, so landmarks are left out.
    for (const file of files) if (!file.landmark) kinds[file.kind] += 1
    return { longest, languages, kinds }
  }, [district.path, isRoot, layout.buildings])

  // A service or package says so, and names the file that makes it one.
  const sector = district.sector === null ? undefined : layout.sectors[district.sector]
  const ownSector = district.isSector ? sector : undefined

  return (
    <>
      <div className="details-head">
        <p className="details-kind">
          {ownSector && <span className="swatch sector-swatch" style={{ borderColor: ownSector.color }} />}
          {isRoot ? 'Full repo' : ownSector ? SECTOR_KINDS[ownSector.kind].one : 'Folder'}
        </p>
        <h2>{ownSector ? ownSector.name : district.name}</h2>
        {!isRoot && <Breadcrumb city={city} repoName={repo.data.repo} folderPath={parentOf(district)} onSelect={onSelect} />}
      </div>

      <dl>
        {ownSector && (
          <>
            <dt>Sector</dt>
            <dd>
              {ownSector.manifest ? (
                <>
                  This folder has its own <code>{ownSector.manifest}</code>
                </>
              ) : (
                <>
                  This folder is in <code>{ownSector.path.split('/')[0]}/</code>
                </>
              )}
            </dd>
          </>
        )}
        {sector && !ownSector && (
          <>
            <dt>{SECTOR_KINDS[sector.kind].one}</dt>
            <dd>
              <button type="button" className="link sector-link" onClick={() => onSelect({ kind: 'dir', index: sector.district }, { fly: true })}>
                <span className="swatch sector-swatch" style={{ borderColor: sector.color }} />
                {sector.name}
              </button>
            </dd>
          </>
        )}
        {district.zone && (
          <>
            <dt>Most files</dt>
            <dd>
              {KINDS[district.zone].label}
              <span className="dim"> ({pluralOf(KINDS[district.zone].look)})</span>
            </dd>
          </>
        )}
        <dt>Files</dt>
        <dd>{formatCount(district.fileCount)}</dd>
        <dt>Total size</dt>
        <dd>{formatBytes(district.sizeBytes)}</dd>
        {!isRoot && (
          <>
            <dt>Part of repo size</dt>
            <dd>{formatShare(layout.totalBytes > 0 ? district.sizeBytes / layout.totalBytes : 0)}</dd>
          </>
        )}
        {SPECIAL_KINDS.filter((kind) => inside.kinds[kind] > 0).map((kind) => (
          <Fragment key={kind}>
            <dt>{KINDS[kind].label}</dt>
            <dd>
              {plural(inside.kinds[kind], 'file')}
              <span className="dim"> ({formatShare(inside.kinds[kind] / district.fileCount)})</span>
            </dd>
          </Fragment>
        ))}
      </dl>

      <section className="connections" aria-label="Contents">
        <h3>Languages</h3>
        <div className="language-bar" role="img" aria-label={languageSummary(inside.languages, district.fileCount)}>
          {inside.languages.map((stat) => (
            <span
              key={stat.language.name}
              title={`${stat.language.name}: ${plural(stat.count, 'file')}`}
              style={{ background: stat.language.color, flexGrow: stat.count }}
            />
          ))}
        </div>
        <p className="language-list">{languageSummary(inside.languages, district.fileCount)}</p>

        <h3>Longest files</h3>
        <ol className="file-list">
          {inside.longest.map((file) => (
            <li key={file.path}>
              <button type="button" onClick={() => onSelect({ kind: 'file', index: file.index }, { fly: true })}>
                <span className="swatch" style={{ background: file.language.color }} />
                <span className="file-list-name">{file.name}</span>
                <span className="dim">{plural(file.lines ?? 0, 'line')}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <div className="details-actions">
        {url && (
          <a className="button primary" href={url} target="_blank" rel="noreferrer">
            Open on GitHub
          </a>
        )}
        <button type="button" onClick={() => onFly({ kind: 'dir', index: district.index })}>
          Go to it
        </button>
        {!isRoot && <CopyButton text={district.path} />}
      </div>
    </>
  )
}

/** "TypeScript 62%, JSON 20%, Markdown 9%, other 9%" */
function languageSummary(languages: LanguageStat[], total: number): string {
  const top = languages.slice(0, 3)
  const parts = top.map((stat) => `${stat.language.name} ${Math.round((stat.count / total) * 100)}%`)
  const rest = total - top.reduce((sum, stat) => sum + stat.count, 0)
  if (rest > 0) parts.push(`other ${Math.round((rest / total) * 100)}%`)
  return parts.join(', ')
}

/** The path of the folder that contains this district, allowing for merged names like "main/java". */
function parentOf(district: District): string {
  const ownParts = district.name.split('/').length
  return district.path.split('/').slice(0, -ownParts).join('/')
}

/** The folders leading to an item. Each one can be clicked to select that folder. */
function Breadcrumb({
  city,
  repoName,
  folderPath,
  onSelect,
}: {
  city: CityModel
  repoName: string
  folderPath: string
  onSelect: DetailsPanelProps['onSelect']
}) {
  const parts = folderPath ? folderPath.split('/') : []
  const crumbs = [{ label: repoName, path: '' }, ...parts.map((part, i) => ({ label: part, path: parts.slice(0, i + 1).join('/') }))]

  return (
    <nav className="breadcrumb" aria-label="Folder path">
      {crumbs.map((crumb, i) => {
        const districtIndex = findDistrict(city, crumb.path)
        return (
          <span key={crumb.path}>
            {i > 0 && <span className="dim"> / </span>}
            <button
              type="button"
              className="link"
              disabled={districtIndex === undefined}
              onClick={() => districtIndex !== undefined && onSelect({ kind: 'dir', index: districtIndex })}
            >
              {crumb.label}
            </button>
          </span>
        )
      })}
    </nav>
  )
}

function CopyButton({ text }: { text: string }) {
  const [result, setResult] = useState<'Copied' | 'Cannot copy' | null>(null)
  useEffect(() => {
    if (!result) return
    const timer = window.setTimeout(() => setResult(null), 1500)
    return () => window.clearTimeout(timer)
  }, [result])
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setResult('Copied')
        } catch {
          // The browser did not give access to the clipboard.
          setResult('Cannot copy')
        }
      }}
    >
      {result ?? 'Copy path'}
    </button>
  )
}

/** Link to a file ("blob") or folder ("tree") on github.com. The sample repo has none. */
function githubUrl(repo: LoadedRepo, kind: 'blob' | 'tree', path: string): string | null {
  if (repo.source === 'sample') return null
  const { owner, repo: name, branch } = repo.data
  const encode = (value: string) => value.split('/').map(encodeURIComponent).join('/')
  const base = `https://github.com/${owner}/${name}`
  return path ? `${base}/${kind}/${encode(branch)}/${encode(path)}` : base
}
