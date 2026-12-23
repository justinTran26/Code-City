import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { flushSync } from 'react-dom'
import type { DirectionalLight } from 'three'
import { addressFor } from './address.ts'
import { buildCity, type CityModel } from './city/buildCity.ts'
import { placeRoadworks, roadworksBox } from './city/eggProps.ts'
import { CameraRig, FLY_ELEVATION, type CameraAim, type CameraApi } from './city/CameraRig.tsx'
import { facingOf, type Facing } from './city/facing.ts'
import { distanceToFit, FIELD_OF_VIEW, partInView } from './city/framing.ts'
import { City, type CityPick } from './city/City.tsx'
import { cityStill, cityTime, frameStep, RISE_SECONDS, shadowRefresh, STILL_TIME } from './city/cityClock.ts'
import { DistrictLabels } from './city/DistrictLabels.tsx'
import { HORIZON } from './city/ground.ts'
import { HillSign } from './city/HillSign.tsx'
import { CLICK_SLOP } from './city/picking.ts'
import { samePick } from './city/picks.ts'
import { StationMark } from './city/Marks.tsx'
import { Sky } from './city/Sky.tsx'
import { sameFilter, type CityFilter } from './city/filter.ts'
import { adjustSharpness, FULL_SHARPNESS, pixelRatio } from './city/smoothness.ts'
import { StreetLife } from './city/StreetLife.tsx'
import { hallBox, planTraffic, stationsIn, trackBoxes } from './city/trafficPlan.ts'
import { importStops, withImportStops } from './city/tour.ts'
import { homeDistance } from './city/view.ts'
import { FrameWatch, Warmup } from './city/Warmup.tsx'
import { isFriday } from './friday.ts'
import { useFrameNow } from './ui/clearArea.ts'
import { Curtain } from './ui/Curtain.tsx'
import { DetailsPanel } from './ui/DetailsPanel.tsx'
import { Legend, type LegendSection } from './ui/Legend.tsx'
import { NavPad } from './ui/NavPad.tsx'
import { Fireworks, SHOW_SECONDS } from './city/Fireworks.tsx'
import { KONAMI, konamiProgress, START_TO_SEE, type SecretEffect } from './secrets.ts'
import { RepoBar } from './ui/RepoBar.tsx'
import { SearchBox } from './ui/SearchBox.tsx'
import { TopActions } from './ui/TopActions.tsx'
import { findLines, MAX_LINES, stopOf, type RailLine, type Station } from './city/rail.ts'
import { Tooltip, type TooltipContent } from './ui/Tooltip.tsx'
import { buildingTooltip, folderTooltip, railTooltip } from './ui/tooltipText.ts'
import { TourCard } from './ui/TourCard.tsx'
import { buildImportGraph, importsOf, type ImportGraph, type Trip } from './imports/graph.ts'
import { useImports } from './useImports.ts'
import { LEAVE_MS, useLeaving } from './useLeaving.ts'
import { useRepo } from './useRepo.ts'

const ANIMATE_KEY = 'codebase-city:animate'
const TOUR_SEEN_KEY = 'codebase-city:tour-seen'
/** Up to this width the details are a sheet at the bottom, where the legend opens. Keep both in step with index.css. */
const NARROW = '(max-width: 760px)'
/** Up to this width there is no room for an open part of the legend and the list of controls side by side. */
const TIGHT = '(max-width: 1210px)'

/** First-time visitors are offered the tour. Starting it once is remembered. */
function tourNotSeenYet(): boolean {
  try {
    return localStorage.getItem(TOUR_SEEN_KEY) === null
  } catch {
    return false // storage is blocked, so the offer could never be dismissed for good
  }
}

/** Animation starts on, unless it was switched off before or the system asks for reduced motion. */
function initialAnimate(): boolean {
  try {
    const saved = localStorage.getItem(ANIMATE_KEY)
    if (saved !== null) return saved === 'on'
  } catch {
    // Storage is blocked. Fall through to the system setting.
  }
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The nearest the camera gets to what it looks at, in city units. */
const MIN_DISTANCE = 4
/** The furthest, as a multiple of the distance that shows the whole city. */
const MAX_DISTANCE = 2.5

/** Room for the name sign above a station, in city units. */
const STATION_SIGN = 1.6

/** The share of the free part of the window that a building fills, at a usual look and at a close one. */
const FILL = 0.68
const FILL_CLOSE = 0.84
const FILL_FOLDER = 0.9

/**
 * Where the camera should look to show a file or folder. Null means "the whole city".
 * `close` is for the tour: near enough to see the shape of the one building the stop is about.
 */
function aimAt(city: CityModel, graph: ImportGraph | null, pick: CityPick, close = false): CameraAim | null {
  const { buildings, districts } = city.layout
  if (pick.kind === 'file') {
    const building = buildings[pick.index]
    const { from, to } = partInView(building, city.layout)
    const box = { width: building.width + 1, depth: building.depth + 1, height: to - from }
    return (frame) => {
      // The tracks as they will be: the lines of the selected file, or every line during the tour.
      const tracks = graph ? trackBoxes(planTraffic(city.layout, graph, close ? null : building.index, null).rail?.tracks ?? [], city.layout.avenue) : []
      // All of the building, between the panels, with the street around it.
      const distanceFrom = (facing: Facing) => Math.max(distanceToFit(box, facing, frame, close ? FILL_CLOSE : FILL), close ? 20 : 24)
      // From the front and low, so the building faces the viewer.
      const facing = facingOf(building, buildings, distanceFrom, tracks)
      return { target: [building.x, building.baseY + (from + to) / 2, building.z], distance: distanceFrom(facing), ...facing }
    }
  }
  const district = districts[pick.index]
  if (district.level === 0) return null
  return (frame, theta) => ({
    target: [district.x, district.y, district.z],
    distance: distanceToFit({ ...district, height: 0 }, { theta, elevation: FLY_ELEVATION }, frame, FILL_FOLDER) + 12,
  })
}

/** The cones and the TODO sign take up this share of the picture. The rest shows the building they belong to. */
const FILL_ROADWORKS = 0.6

/** Where the camera should look to show the cones and the TODO sign in front of a building. */
function aimAtRoadworks(city: CityModel, graph: ImportGraph, index: number): CameraAim | null {
  const sign = placeRoadworks(city.layout, graph).signs.find((each) => each.building === index)
  if (!sign) return null
  const box = roadworksBox(sign)
  const tracks = trackBoxes(planTraffic(city.layout, graph, null, null).rail?.tracks ?? [], city.layout.avenue)
  return (frame) => {
    const distanceFrom = (facing: Facing) => Math.max(distanceToFit(box, facing, frame, FILL_ROADWORKS), 7)
    const facing = facingOf(box, city.layout.buildings, distanceFrom, tracks)
    return { target: [box.x, box.baseY + box.height, box.z], distance: distanceFrom(facing), ...facing }
  }
}

/** Where the camera should look to show a train station, with some of its tracks on both sides. */
function aimAtStation(city: CityModel, graph: ImportGraph, station: Station): CameraAim {
  const hall = hallBox(station)
  const box = { width: hall.width * 2, depth: hall.depth + 1, height: hall.height + STATION_SIGN }
  const tracks = trackBoxes(planTraffic(city.layout, graph, null, null).rail?.tracks ?? [], city.layout.avenue)
  return (frame) => {
    const distanceFrom = (facing: Facing) => Math.max(distanceToFit(box, facing, frame, FILL_CLOSE), 14)
    const facing = facingOf(hall, city.layout.buildings, distanceFrom, tracks, true)
    return { target: [hall.x, hall.baseY + box.height / 2, hall.z], distance: distanceFrom(facing), ...facing }
  }
}

export default function App() {
  const { loaded, loading, error, load, loadSample } = useRepo()
  const data = loaded?.data ?? null
  const city = useMemo(() => (data ? buildCity(data) : null), [data])
  // Which files import which. It arrives after the city for repos that are not preloaded, so it is kept apart from the layout.
  const { imports, status: importStatus } = useImports(loaded)
  const graph = useMemo(
    () => (city && loaded && imports ? buildImportGraph(city.layout.buildings, loaded.data.files, imports) : null),
    [city, loaded, imports],
  )
  const trainLines = useMemo(() => {
    const total = city && graph ? findLines(city.layout, graph.trips).length : 0
    return { total, shown: Math.min(total, MAX_LINES) }
  }, [city, graph])
  const [hoveredTrip, setHoveredTrip] = useState<Trip | null>(null)
  const [hoveredRail, setHoveredRail] = useState<RailLine | Station | null>(null)
  // The guided tour. Its stops about traffic, notes and dead code can only be written once the imports are known.
  const tour = useMemo(() => (city ? withImportStops(city.tour, importStops(city.layout, graph, city.tour)) : []), [city, graph])
  const stations = useMemo(() => (city && graph ? stationsIn(city.layout, graph) : []), [city, graph])

  // The city that has been prepared and can be shown. Until it is the current one, the curtain is closed.
  const [preparedCity, setPreparedCity] = useState<CityModel | null>(null)
  const ready = city !== null && preparedCity === city
  const handlePrepared = useCallback(() => setPreparedCity(city), [city])
  // How sharp the city is drawn. It goes down by itself where drawing is slow (see smoothness.ts).
  const [sharpness, setSharpness] = useState(FULL_SHARPNESS)
  const handleSpell = useCallback((frameMs: number) => setSharpness((now) => adjustSharpness(now, frameMs)), [])

  const [hovered, setHovered] = useState<CityPick | null>(null)
  const [selected, setSelected] = useState<CityPick | null>(null)
  // The open part of the legend, and the list of controls. A small window has room for one of them.
  const [legendSection, setLegendSection] = useState<LegendSection | null>(null)
  const [help, setHelp] = useState(false)
  const [filter, setFilter] = useState<CityFilter | null>(null)
  const [animate, setAnimate] = useState(initialAnimate)
  const cameraRef = useRef<CameraApi>(null)
  // Where the mouse button last went down, to tell a click from the end of a drag.
  const pressedAt = useRef({ x: 0, y: 0 })
  // Until the visitor first touches it, the camera sways slowly, like a game's title screen.
  const [drifting, setDrifting] = useState(true)

  // The guided tour: a card explains one thing at a time while the camera
  // flies to a real example of it. The visitor moves on when they are ready.
  const [tourStep, setTourStep] = useState<number | null>(null)
  // True once a tour has ended, so the keyboard returns to the tour button.
  const [tourEnded, setTourEnded] = useState(false)
  const [offerTour, setOfferTour] = useState(tourNotSeenYet)
  // The stops about the text of the files join the tour when the imports arrive, just before the closing stop.
  // A visitor who is on the closing stop at that moment stays on it.
  const [tourLength, setTourLength] = useState(tour.length)
  if (tour.length !== tourLength) {
    setTourLength(tour.length)
    if (tourStep !== null && tourStep === tourLength - 1) setTourStep(tour.length - 1)
  }
  const touring = tourStep !== null
  // The train station that the tour shows now. A station is not a file or a folder, so it cannot be selected.
  const tourPick = tourStep === null ? null : (tour[tourStep]?.pick ?? null)
  const tourStation = tourPick?.kind === 'station' ? (stations[tourPick.index] ?? null) : null
  // Selecting a file leaves only its traffic on the streets. At a tour stop the file is only
  // marked, so the traffic keeps running until the stop that explains it.
  const trafficFile = selected?.kind === 'file' && (!touring || tour[tourStep]?.traffic) ? selected.index : null
  // When the details close, their panel stays for a moment to slide away.
  const open = touring ? null : selected
  const closing = useLeaving(open, animate ? LEAVE_MS : 0).at(-1) // the last one that was open
  const panel = open ?? closing ?? null
  // What is picked stays in the part of the window that no panel covers (see framing.ts).
  const reframe = useCallback(() => cameraRef.current?.reframe(), [])
  useFrameNow(selected !== null || tourStation !== null, `${open?.kind} ${open?.index} ${tourStep}`, reframe)

  function showLegendSection(section: LegendSection | null) {
    setLegendSection(section)
    if (section && window.matchMedia(TIGHT).matches) setHelp(false)
  }

  function showHelp(open: boolean) {
    setHelp(open)
    if (open && window.matchMedia(TIGHT).matches) setLegendSection(null)
  }

  function rememberTourSeen() {
    setOfferTour(false)
    try {
      localStorage.setItem(TOUR_SEEN_KEY, 'yes')
    } catch {
      // Storage is blocked. The offer comes back next visit, which is harmless.
    }
  }

  function showTourStop(step: number) {
    const stop = tour[step]
    if (!stop) return
    rememberTourSeen()
    setTourStep(step)
    setTourEnded(false)
    setLegendSection(null)
    setHelp(false)
    setFilter(stop.filter)
    setDrifting(true)
    if (stop.pick?.kind === 'station') {
      const station = stations[stop.pick.index]
      // The card must be on the page before the flight starts: the camera aims for the space it leaves free.
      flushSync(() => setSelected(null))
      if (city && graph && station) cameraRef.current?.flyTo(aimAtStation(city, graph, station), true)
    } else if (stop.pick) {
      // From the front, so the names painted on the ground read the right way up. Close, so the building the stop is about is easy to see.
      // The stop about traffic stays farther away, so the arcs and the vehicles on the streets are in view.
      handleSelect({ kind: stop.pick.kind, index: stop.pick.index }, { fly: true, fromFront: true, close: !stop.traffic, roadworks: stop.roadworks })
    } else {
      setSelected(null)
      cameraRef.current?.home()
    }
  }

  function endTour() {
    if (tourStep === null) return
    // Switch off any spotlight the tour left on.
    if (tour[tourStep]?.filter) setFilter(null)
    setTourStep(null)
    setTourEnded(true)
  }

  function toggleAnimate() {
    const next = !animate
    setAnimate(next)
    try {
      localStorage.setItem(ANIMATE_KEY, next ? 'on' : 'off')
    } catch {
      // Storage is blocked. The choice lasts until the page is closed.
    }
  }

  // A different city is on screen: forget what was pointed at in the old one.
  const [shownCity, setShownCity] = useState(city)
  if (city !== shownCity) {
    setShownCity(city)
    setHovered(null)
    setHoveredTrip(null)
    setHoveredRail(null)
    setSelected(null)
    setFilter(null)
    setTourStep(null)
    setTourEnded(false)
    setDrifting(true)
  }

  const fly = useCallback(
    (pick: CityPick, fromFront = false, close = false, roadworks = false) => {
      if (!city) return
      const aim = (roadworks && graph && aimAtRoadworks(city, graph, pick.index)) || aimAt(city, graph, pick, close)
      if (aim) cameraRef.current?.flyTo(aim, fromFront)
      else cameraRef.current?.home()
    },
    [city, graph],
  )

  const handleHover = useCallback((pick: CityPick | null) => {
    setHovered((current) => (samePick(current, pick) ? current : pick))
  }, [])

  const handleSelect = useCallback(
    (pick: CityPick, options?: { fly?: boolean; fromFront?: boolean; close?: boolean; roadworks?: boolean }) => {
      // In a narrow window the details open where the legend does.
      if (window.matchMedia(NARROW).matches) setLegendSection(null)
      // The details must be on the page before the flight starts: the camera aims for the space they leave free.
      if (options?.fly) flushSync(() => setSelected(pick))
      else setSelected(pick)
      if (options?.fly) fly(pick, options.fromFront, options.close, options.roadworks)
    },
    [fly],
  )

  // One click on a building or a folder, in the city or on the map, selects it and goes there.
  const handleCanvasSelect = useCallback(
    (pick: CityPick) => {
      setDrifting(false)
      handleSelect(pick, { fly: true })
    },
    [handleSelect],
  )
  const stopDrifting = useCallback(() => setDrifting(false), [])
  // A click on a vehicle selects the file it set out from, which leaves only that file's traffic.
  const handlePickFile = useCallback((index: number) => handleSelect({ kind: 'file', index }), [handleSelect])

  // A shared link can point at one file: ?repo=owner/name&file=src/index.ts
  // That file is selected when the repo in the link is shown for the first time, and the opening camera shot ends on it.
  const [linkedFile] = useState(() => new URLSearchParams(window.location.search).get('file'))
  const [linkedCity, setLinkedCity] = useState<CityModel | null>(null)
  if (city && loaded?.fromAddress && !linkedCity) {
    setLinkedCity(city)
    const index = linkedFile === null ? undefined : city.buildingByPath.get(linkedFile)
    if (index !== undefined) setSelected({ kind: 'file', index })
  }
  const openingFocus = useMemo(() => {
    if (!city || city !== linkedCity || linkedFile === null) return null
    const index = city.buildingByPath.get(linkedFile)
    return index === undefined ? null : aimAt(city, graph, { kind: 'file', index })
  }, [city, graph, linkedCity, linkedFile])

  // Keep the page address and tab title in step with what is on screen, so the address can be shared.
  useEffect(() => {
    if (!loaded || !city) return
    const address = addressFor(loaded, selected?.kind === 'file' ? (city.layout.buildings[selected.index]?.path ?? null) : null)
    if (address !== null) window.history.replaceState(null, '', address || window.location.pathname)
    document.title = loaded.source === 'sample' ? 'Codebase City' : `${loaded.data.owner}/${loaded.data.repo} in Codebase City`
  }, [loaded, city, selected])

  // Secret codes (see secrets.ts). Fireworks go up over the city, and a line of text says why.
  const [fireworks, setFireworks] = useState(0)
  // No deploys on Friday, so the rockets stay down (see friday.ts). A secret word makes it Friday on any day.
  const [friday, setFriday] = useState(() => isFriday())
  const [secretNote, setSecretNote] = useState<string | null>(null)
  const celebrate = useCallback((effect: SecretEffect) => {
    if (effect === 'fireworks') setFireworks((shows) => shows + 1)
    else setFriday(effect === 'friday')
  }, [])
  // The fireworks and the note clear themselves once the show is over.
  useEffect(() => {
    if (fireworks === 0 && secretNote === null) return
    const done = window.setTimeout(() => {
      setFireworks(0)
      setSecretNote(null)
    }, SHOW_SECONDS * 1000)
    return () => window.clearTimeout(done)
  }, [fireworks, secretNote])
  // The Konami code, typed anywhere but in a text box.
  useEffect(() => {
    let progress = 0
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      progress = konamiProgress(progress, event.code)
      if (progress < KONAMI.length) return
      progress = 0
      celebrate('fireworks')
      // The search box shows its own replies. This code is typed anywhere, so it needs a note.
      setSecretNote(animate ? 'You entered the Konami code. See the fireworks.' : `You entered the Konami code. ${START_TO_SEE}`)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [celebrate, animate])

  // Escape closes the details panel.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setSelected(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const tooltip = useMemo<TooltipContent | null>(() => {
    if (city && hoveredTrip) {
      const from = city.layout.buildings[hoveredTrip.from]
      const to = city.layout.buildings[hoveredTrip.to]
      if (from && to) {
        const title = `${from.name} imports ${to.name}`
        // For a train the two projects say more than the general rule does.
        if (hoveredTrip.vehicle === 'train') return { title, lines: [`This train goes from ${stopOf(city.layout, from).name} to ${stopOf(city.layout, to).name}`] }
        return { title, lines: [importsOf(hoveredTrip.vehicle, 1)] }
      }
    }
    if (hoveredRail) return railTooltip(hoveredRail)
    // The details already say it all, and the label would lie on top of the building.
    if (!city || !hovered || samePick(hovered, open)) return null
    if (hovered.kind === 'file') {
      const building = city.layout.buildings[hovered.index]
      return building ? buildingTooltip(building, city.layout) : null
    }
    const district = city.layout.districts[hovered.index]
    return district ? folderTooltip(district, city.layout) : null
  }, [city, hovered, hoveredTrip, hoveredRail, open])

  return (
    <main className={['app', touring && 'touring', !ready && 'waiting'].filter(Boolean).join(' ')}>
      <Canvas
        role="img"
        aria-label={loaded ? `3D city of ${loaded.source === 'sample' ? '' : `${loaded.data.owner}/`}${loaded.data.repo}. Use W A S D or the arrow keys to move. Use Q and E to turn. Use R and F to tilt. Use plus and minus to zoom. You can also use the find box and the legend with the keyboard.` : '3D city'}
        shadows="percentage"
        // With animation off, only redraw when something changes. That saves battery.
        // Until the city is ready nothing is drawn at all: Warmup draws the first frame itself.
        frameloop={!ready ? 'never' : animate ? 'always' : 'demand'}
        dpr={pixelRatio(sharpness)}
        // Nothing of the page shows through the city, and the building sites count on that (see buildingMaterial.ts).
        gl={{ alpha: false }}
        camera={{ fov: FIELD_OF_VIEW }}
        // A click on the empty sky clears the selection. Letting go after a drag is not a click.
        onPointerMissed={(event) => {
          if (Math.hypot(event.clientX - pressedAt.current.x, event.clientY - pressedAt.current.y) <= CLICK_SLOP) setSelected(null)
        }}
        // Touching the city takes over from the slow sway.
        onPointerDown={(event) => {
          pressedAt.current = { x: event.clientX, y: event.clientY }
          setDrifting(false)
        }}
        onWheel={() => setDrifting(false)}
      >
        <color attach="background" args={[HORIZON]} />
        {city && (
          <Scene
            city={city}
            animate={animate}
            drift={drifting}
            arrowKeys={tourStep === null}
            openingFocus={openingFocus}
            hovered={hovered}
            selected={selected}
            trafficFile={trafficFile}
            station={tourStation}
            filter={filter}
            onHover={handleHover}
            onSelect={handleCanvasSelect}
            onUserMove={stopDrifting}
            cameraRef={cameraRef}
            fireworks={animate ? fireworks : 0}
            friday={friday}
            graph={graph}
            hoveredTrip={hoveredTrip}
            onHoverTrip={setHoveredTrip}
            onHoverRail={setHoveredRail}
            onPickFile={handlePickFile}
            onPrepared={handlePrepared}
            onSpell={handleSpell}
          />
        )}
      </Canvas>
      <Curtain
        open={ready}
        // One sentence for the whole wait. The name is known before the repo has loaded.
        message={`Wait. The app builds the city of ${(loaded ? loaded.data.repo : loading?.split('/')[1]) ?? 'this repo'}.`}
        animate={animate}
      />

      {secretNote && (
        <p className="secret-note panel" role="status">
          {secretNote}
        </p>
      )}

      <header className="panel top-bar" data-covers>
        <RepoBar
          loaded={loaded}
          loading={loading}
          error={error}
          fileCount={city?.layout.buildings.length ?? 0}
          totalBytes={city?.layout.totalBytes ?? 0}
          hiddenFiles={city?.hiddenFiles ?? 0}
          onLoad={load}
          onSample={loadSample}
        />
        {city && loaded && (
          <>
            <SearchBox
              // A new city starts with an empty search box.
              key={`${loaded.data.owner}/${loaded.data.repo}/${loaded.data.fetchedAt}`}
              search={city.search}
              buildings={city.layout.buildings}
              onSecret={celebrate}
              still={!animate}
              onRepo={load}
              onPick={(index) => {
                setDrifting(false)
                handleSelect({ kind: 'file', index }, { fly: true })
                // The list of results closes, so move the keyboard to the details of what was picked.
                requestAnimationFrame(() => document.querySelector<HTMLElement>('.details')?.focus())
              }}
            />
            <TopActions
              animate={animate}
              onToggleAnimate={toggleAnimate}
              offerTour={offerTour}
              touring={tourStep !== null}
              onStartTour={() => showTourStop(0)}
              focusTourButton={tourEnded}
            />
          </>
        )}
      </header>

      {city && loaded && (
        <>
          <div className="right-column">
            {/* During the tour only its card shows, so there is one thing to read. The details come back when it ends. */}
            {panel && (
              <DetailsPanel
                leaving={!open}
                city={city}
                repo={loaded}
                graph={graph}
                friday={friday}
                selected={panel}
                onSelect={handleSelect}
                onFly={fly}
                onClose={() => setSelected(null)}
              />
            )}
            <NavPad layout={city.layout} repoName={loaded.data.repo} selected={selected} camera={cameraRef} onGoTo={handleCanvasSelect} help={help} onHelp={showHelp} />
          </div>

          {/* The tour's card takes the legend's place. */}
          {tourStep !== null && tour[tourStep] ? (
            <TourCard
              stop={tour[tourStep]}
              step={tourStep}
              total={tour.length}
              onBack={() => showTourStop(tourStep - 1)}
              onNext={() => (tourStep + 1 < tour.length ? showTourStop(tourStep + 1) : endTour())}
              onEnd={endTour}
            />
          ) : (
            <Legend
              languages={city.layout.languages}
              sectors={city.layout.sectors}
              onPickSector={(sector) => {
                const next: CityFilter = { by: 'sector', sector: sector.index }
                const on = !sameFilter(filter, next)
                setFilter(on ? next : null)
                // Sectors can be small and far apart, so go and look at the one that was picked.
                if (on) {
                  setDrifting(false)
                  handleSelect({ kind: 'dir', index: sector.district }, { fly: true, fromFront: true })
                }
              }}
              graph={graph}
              importStatus={importStatus}
              trainLines={trainLines}
              kinds={city.layout.kinds}
              landmarks={city.layout.landmarks}
              onPickLandmark={(landmark) => {
                const next: CityFilter = { by: 'landmark', landmark }
                const on = !sameFilter(filter, next)
                setFilter(on ? next : null)
                // Landmarks are single buildings, so go to the main one: the one nearest the top of the repo.
                const main = city.layout.buildings
                  .filter((building) => building.landmark === landmark)
                  .sort((a, b) => a.path.split('/').length - b.path.split('/').length)[0]
                if (on && main) {
                  setDrifting(false)
                  handleSelect({ kind: 'file', index: main.index }, { fly: true, fromFront: true })
                }
              }}
              filter={filter}
              section={legendSection}
              onSection={showLegendSection}
              onToggle={(next) => setFilter((current) => (sameFilter(current, next) ? null : next))}
            />
          )}
        </>
      )}

      {loading && city && (
        <p className="loading loading-toast" role="status">
          Wait. The app loads {loading}…
        </p>
      )}

      <Tooltip content={tooltip} />
    </main>
  )
}

type SceneProps = {
  city: CityModel
  /** Above 0 while a fireworks show is on. A new number is a new show. */
  fireworks: number
  /** The rockets stay on the ground. */
  friday: boolean
  animate: boolean
  /** Sway slowly from side to side around whatever is being looked at. */
  drift: boolean
  /** False while the guided tour is using the arrow keys. */
  arrowKeys: boolean
  openingFocus: CameraAim | null
  hovered: CityPick | null
  selected: CityPick | null
  /** The file whose traffic is all the city shows. Null means the traffic of every file. */
  trafficFile: number | null
  /** The train station that the guided tour shows. */
  station: Station | null
  filter: CityFilter | null
  onHover: (pick: CityPick | null) => void
  onSelect: (pick: CityPick) => void
  /** The user moved the camera by keyboard, minimap or button. */
  onUserMove: () => void
  cameraRef: Ref<CameraApi>
  /** Which files import which. Null until that has been read. */
  graph: ImportGraph | null
  hoveredTrip: Trip | null
  onHoverTrip: (trip: Trip | null) => void
  onHoverRail: (about: RailLine | Station | null) => void
  onPickFile: (building: number) => void
  /** The first frame of this city has been drawn, out of sight. */
  onPrepared: () => void
  /** How long a typical frame took lately, in milliseconds. */
  onSpell: (frameMs: number) => void
}

/** Everything inside the 3D canvas: sky, fog, lights, camera and the city itself. */
function Scene({ city, animate, drift, arrowKeys, openingFocus, hovered, selected, trafficFile, station, filter, onHover, onSelect, onUserMove, cameraRef, fireworks, friday, graph, hoveredTrip, onHoverTrip, onHoverRail, onPickFile, onPrepared, onSpell }: SceneProps) {
  const { layout } = city
  const { size } = layout
  // Fog and zoom limits follow the "whole city" viewing distance, which depends on the window shape.
  const viewDistance = useThree((state) => homeDistance(size, state.size))

  return (
    <>
      <fog attach="fog" args={[HORIZON, viewDistance * 1.6, viewDistance * 5]} />
      {/* Restarted for each city, so every city gets its own rise animation. */}
      <CityClock key={`clock-${city.id}`} animate={animate} />
      <CameraRig
        key={`camera-${city.id}`}
        citySize={size}
        maxHeight={layout.maxHeight}
        minDistance={MIN_DISTANCE}
        maxDistance={viewDistance * MAX_DISTANCE}
        animate={animate}
        arrowKeys={arrowKeys}
        onUserMove={onUserMove}
        drift={drift}
        opening={openingFocus}
        ref={cameraRef}
      />
      {/*
        Drag swings the camera around the city in 3D. Right-drag (or Shift+drag) slides across the
        ground, never up into the sky, and the wheel zooms to the pointer. The keyboard, the minimap
        and a click on a building or folder do the traveling (see CameraRig.tsx).
      */}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.14}
        rotateSpeed={0.7}
        screenSpacePanning={false}
        zoomToCursor
        maxPolarAngle={Math.PI / 2 - 0.05} // stop the camera going underground (CameraRig's LOWEST_VIEW)
        minDistance={MIN_DISTANCE}
        maxDistance={viewDistance * MAX_DISTANCE}
      />
      <Sky citySize={size} animate={animate} />
      <HillSign key={`hill-${city.id}`} layout={layout} onHover={onHover} onSelect={onSelect} />
      {/* Rebuilt for each city size, so the shadow area always covers the whole city. */}
      <Lights key={size} size={size} />
      <City
        key={`city-${city.id}`}
        layout={layout}
        hovered={hovered}
        selected={selected}
        filter={filter}
        onHover={onHover}
        onSelect={onSelect}
      />
      <StreetLife
        key={`streets-${city.id}`}
        layout={layout}
        filter={filter}
        graph={graph}
        friday={friday}
        selectedFile={trafficFile}
        hoveredTrip={hoveredTrip}
        onHoverTrip={onHoverTrip}
        onHoverRail={onHoverRail}
        onPickFile={onPickFile}
        onHover={onHover}
        onSelect={onSelect}
      />
      <StationMark key={`station-${city.id}`} station={station} layout={layout} />
      {fireworks > 0 && <Fireworks show={fireworks} citySize={size} maxHeight={layout.maxHeight} />}
      <DistrictLabels districts={layout.districts} sectors={layout.sectors} />
      {/* Last, so that everything above is in place when it starts. */}
      <Warmup key={`warmup-${city.id}`} onReady={onPrepared} />
      {animate && <FrameWatch key={`watch-${city.id}`} onSpell={onSpell} />}
    </>
  )
}

/**
 * Advances the shared city clock once per frame. With animation off the clock
 * is parked at a value where everything is in its finished state.
 */
function CityClock({ animate }: { animate: boolean }) {
  const running = useRef(0) // seconds the city has been moving for
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    running.current = 0
    cityTime.value = 0
    shadowRefresh.until = 0
  }, [])

  useLayoutEffect(() => {
    cityStill.value = !animate
    if (!animate) {
      // Parked safely after anything that was mid-animation, so it all shows as finished.
      cityTime.value = Math.max(STILL_TIME, cityTime.value + 10)
      // Switched on again, the buildings are already up.
      running.current = Math.max(running.current, RISE_SECONDS + 3)
    }
    invalidate()
  }, [animate, invalidate])

  // A negative priority makes this run before every other per-frame update.
  useFrame((_, delta) => {
    if (!animate) return
    running.current += frameStep(delta)
    cityTime.value = running.current
  }, -1)

  return null
}

function Lights({ size }: { size: number }) {
  const moonRef = useRef<DirectionalLight>(null)
  const settled = useRef(false)
  // Bigger cities get a sharper shadow map, so shadows do not turn blocky.
  const shadowMapSize = size > 250 ? 4096 : 2048

  // The browser can take the graphics card away for a moment (the computer slept, say). Three.js then
  // sends the city over again, but not what was drawn only once: the shadows.
  const canvas = useThree((state) => state.gl.domElement)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const redraw = () => {
      shadowRefresh.once = true
      invalidate()
    }
    canvas.addEventListener('webglcontextrestored', redraw)
    return () => canvas.removeEventListener('webglcontextrestored', redraw)
  }, [canvas, invalidate])

  // Shadows only change while buildings are rising or sinking. The rest of
  // the time, draw them once and reuse the result.
  useFrame(() => {
    const shadow = moonRef.current?.shadow
    if (!shadow) return
    const moving = cityTime.value < RISE_SECONDS + 0.2 || cityTime.value < shadowRefresh.until
    if (moving) {
      shadow.autoUpdate = true
      settled.current = false
    } else if (!settled.current || shadowRefresh.once) {
      shadow.autoUpdate = false
      shadow.needsUpdate = true
      settled.current = true
      shadowRefresh.once = false
    }
  })

  return (
    <>
      <hemisphereLight args={['#a9c0ff', '#0a0f1c', 0.7]} />
      {/* Moonlight: cool, and bright enough that language colors stay easy to tell apart. */}
      <directionalLight
        ref={moonRef}
        color="#dbe6ff"
        position={[size * 0.6, size * 1.2, size * 0.3]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-size}
        shadow-camera-right={size}
        shadow-camera-top={size}
        shadow-camera-bottom={-size}
        shadow-camera-near={0.1}
        shadow-camera-far={size * 4}
        shadow-bias={-0.0005}
      />
      {/* Soft light from the opposite side, so the back of the city is not black. */}
      <directionalLight color="#b8c8ff" position={[-size * 0.5, size * 0.6, -size * 0.7]} intensity={0.8} />
    </>
  )
}
