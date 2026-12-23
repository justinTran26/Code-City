# How Codebase City is built

For people who want to change the code. For what the city shows, see the [guide](guide.md).

## How the code is organized

```
src/
  main.tsx              Starts the app, or shows the crash screen
  index.css             The look of every panel, and what changes on small screens
  App.tsx               Page layout, app state, the 3D canvas and its lights
  useRepo.ts            Loads a repo and tracks loading and error state
  address.ts            The page address that shows the same repo and file again
  useImports.ts         Gets a repo's imports: from its snapshot, or by reading files in the background
  types.ts              Shared data shapes (RepoData, CityNode)
  format.ts             Number, size and date formatting
  search.ts             File search and ranking
  friday.ts             Is it Friday?

  github/               Getting repo data
    parseRepoUrl.ts       "owner/name" out of whatever was pasted
    api.ts                The two GitHub API calls, and friendly errors
    cache.ts              Saving repos and the optional token in the browser
    showcase.ts           The list of preloaded repos
    loadRepo.ts           Picks a source: saved copy, preloaded snapshot, or GitHub
    buildTree.ts          Flat file list -> folder tree

  imports/              Which file imports which
    manifests.ts          Reads package names and entry files out of package.json and go.mod
    extract.ts            Pulls the import lines out of one file's text (JS/TS, Python, Go, CSS)
    resolve.ts            Works out which file in the repo an import points at
    todos.ts              Counts the TODO notes in one file's comments
    unused.ts             Finds the files that no other file imports or starts
    importData.ts         Which files are worth reading, and what was found in them
    fetchImports.ts       Reads a pasted repo's files in the browser
    graph.ts              Imports as trips: car, bus or train, and who imports whom. Also the TODO notes and the dead code

  city/                 Turning data into a 3D city
    layout.ts             Treemap: where every district and building goes
    buildCity.ts          Everything derived from one repo (layout, search, tour stops)
    languages.ts          File extension -> language name and color, and the lines-of-code estimate
    fileKinds.ts          File path -> code, test, example, docs, style, util, tool, config, generated or asset
    sectors.ts            Finds the services, apps and packages in a repo
    landmarks.ts          Which files are landmarks (README, LICENSE, package.json...)
    landmarkShapes.ts     The 3D shape of each landmark
    shapeParts.ts         Helpers for building a shape out of colored boxes
    filter.ts             The legend spotlight: which buildings it hides
    tour.ts               The guided tour's stops, written for the loaded repo and what its files say
    City.tsx              Draws districts, borders, fences and buildings, hover and selection
    buildingMaterial.ts   The building look: windows, half-built test towers, murals, control boxes, show homes, rise and sink animations
    picking.ts            Fast "which building is under the mouse?"
    picks.ts              Which buildings and folders are marked as selected
    Marks.tsx             The pale yellow mark on what is selected, or on the station the tour shows: an outline, or a frame on the ground, with a beam of light
    frames.ts             The four bars of a frame around a folder or a building
    streets.ts            Where roads, lamps and lane markings go
    routes.ts             The streets as a road network, and the route from one building to another
    fleet.ts              Which imports are out on the streets right now
    rail.ts               The train lines between projects: which ones, where their tracks go, and how big each station is
    stationShape.ts       The 3D shape of a train station
    ribbon.ts             Stretches a shape along a path (tracks, and the route of a hovered vehicle)
    tripMarks.ts          The beams of light where a trip starts and ends
    Traffic.tsx           Draws the cars and buses, and a selected file's arcs
    Rail.tsx              Draws the tracks, stations and trains
    TripWay.tsx           Draws the whole route of the vehicle under the mouse
    StreetLife.tsx        Draws lamps, lane markings and rooftop lights, and holds the traffic
    glowTexture.ts        The soft glow used for lamps and headlights
    trafficPlan.ts        Which vehicles and tracks a selection or a spotlight shows, for the drawing and for the camera
    props.ts              Where trees, pylons, workshop signs, flags, cranes, landmarks and mascots go
    propShapes.ts         The 3D shape of each of those, and their surface
    RoofProps.tsx         Draws them, and keeps the cranes swinging and the rockets flying
    mascots.ts            Easter eggs: which file gets which mascot
    mascotShapes.ts       The 3D shape of each mascot
    whaleShape.ts         The Docker whale, and its pool
    venues.ts             Easter eggs: which file is marked as a hospital, a train station...
    venueProps.ts         Where the big signs with a picture stand, and the figures and street fronts of the few shown in full
    pictureSigns.ts       The shape and the lettering of those signs
    signPictures.ts       The picture on each of them
    venueShapes.ts        The 3D shapes of the figures and street fronts
    eggs.ts               Every easter egg of one file, in words, for the details panel
    kong.ts  Kong.tsx     King Kong: which tower, how he climbs, and drawing him
    kongShape.ts          His body: a few flat-colored blocks, like the other characters
    kongBones.ts          His bones and joints
    kongFigure.ts         Body and bones together, and how they take up a pose
    flight.ts             How high a rocket is at each moment
    dottedHouse.ts        Which files are a dotted outline
    copies.ts             Which files are a copy, and of what
    eggProps.ts           Where the Friday signs, the cones, the TODO signs and the ghosts over dead code go
    eggShapes.ts          The 3D shapes of all of these
    textSigns.ts          Signs with words on them
    Fireworks.tsx         The fireworks a secret code sets off
    sparkMaterial.ts      The look and the flight of their sparks
    LandmarkSigns.tsx     The name sign over every landmark
    DistrictLabels.tsx    Folder and sector names painted on the ground
    Sky.tsx               Night sky, stars and the ground
    ground.ts             The colors of the plain ground around the city
    HillSign.tsx          The name of the repo on the hill behind the city, and when it sinks out of the way
    hillSign.ts           Where each letter stands, how high the hill is, and the look of both
    hillLetters.ts        The outlines of the letters
    CameraRig.tsx         Opening shot, fly-to, keyboard moves, and the idle sway
    facing.ts             Where the camera stands to see the front of a building, clear of its neighbors and the tracks
    framing.ts            The part of the window that no panel covers, and how far away a building fits in it
    frameNow.ts           That part at this moment, shared by the panels and the camera
    navigation.ts         Which key does what, which way is forward, where the city ends
    cameraView.ts         What the camera is looking at, shared with the minimap
    cityClock.ts          One shared clock for every animation
    Warmup.tsx            Gets a new city ready behind the loading screen, and times the frames
    Rehearsal.tsx         Draws one speck of each surface that shows up late, so its first use does not stop the picture
    usePresence.ts        Fades the marks in the city in and out
    smoothness.ts         Draws the city with fewer pixels on a computer that is too slow for all of them
    view.ts               Where the camera sits to see the whole city

  ui/                   The panels over the canvas
    RepoBar.tsx  SearchBox.tsx  TopActions.tsx    The top bar: the repo, search, the tour
    DetailsPanel.tsx  Legend.tsx  Tooltip.tsx
    tooltipText.ts        What the label at the mouse says about a building or a folder
    clearArea.ts          Measures the panels, so the camera knows which part of the window is free
    NavPad.tsx            The minimap and the zoom, turn and view buttons
    TourCard.tsx          The tour's text card, with Back and Next
    Curtain.tsx           The loading screen, until the first frame of the city is ready. Its styles and a first copy are in index.html, so it shows before the app has loaded
    CrashScreen.tsx       What shows in place of the city after an error, or in a browser without 3D

  data/sampleRepo.ts    A small made-up repo, used when GitHub cannot be reached
  webgl.ts              Can this browser draw 3D?
  useLeaving.ts         Keeps a thing that was just taken away for a moment, so it can fade out
  secrets.ts            The Konami code and the search box's secret answers

scripts/fetch-showcase.ts   Downloads the preloaded repos and reads their imports (npm run showcase)
public/showcase/            The preloaded repo snapshots
public/share.jpg            The picture that chat apps and social sites show with a link to the app
tests/                      Unit tests for the non-visual logic
.github/workflows/checks.yml   Runs the code check, the tests and the build on GitHub after every push
```

## How it works

1. `github/api.ts` asks GitHub for the repo's default branch, then for every file path and size in one request.
2. `layout.ts` runs a treemap (from `d3-hierarchy`) over the folder tree. A treemap splits a square into nested rectangles: one per folder, then one per file. The gaps left between folders are the streets.
3. Folder rectangles become flat slabs, stacked one level higher per folder depth. File rectangles become building lots. Height comes from the file's length in lines of code, using a square root so one huge file does not flatten the rest. GitHub's file list gives sizes but not line counts, and fetching every file would cost one API call each, so lines are estimated: size divided by a typical line length for the language (`languages.ts`). The app says "approximately" wherever it shows them. Parks are flat, warehouses stay squat, billboards and landmarks follow the size of their lot, and data files (JSON, YAML, Markdown, text) stop at 40% of the tallest tower, so a 400 KB lockfile, snapshot or photo does not dwarf the code people wrote. The scale itself is set by the longest file written in a programming language.
4. `City.tsx` draws every building with a single `InstancedMesh`, which lets the graphics card repeat one box shape for all files in one batch. Lamps, vehicles and lane markings are drawn the same way. The roads inside folders are one thin dark layer over the ground: every lot brings its half of the street around it (`placeRoads` in `streets.ts`).
5. Imports are found without any AI: `imports/extract.ts` picks the import lines out of a file with pattern matching, and `imports/resolve.ts` matches each one to a file in the repo using the list of paths and the names in the repo's `package.json` and `go.mod` files. `routes.ts` treats the streets as loops around every building and folder, joined where two loops run side by side, and finds the shortest way from the front door of the importing file to the front door of the imported one. Then it cuts out stretches that a vehicle would drive only to turn round, and rounds off every corner.
6. Windows, roof rims and the rise animation are not separate objects. They are a few extra lines in the building's *shader* (the small program the graphics card runs for every pixel), in `buildingMaterial.ts`. That is why 20,000 animated buildings stay smooth.
7. A new city is prepared behind a loading screen (`Warmup.tsx`). The graphics card builds its shaders in the background and draws one frame out of sight. Only then does the city appear and start to rise, so the opening does not freeze part-way. Surfaces that show up later, such as the mark on a selected building, are drawn there once too (`Rehearsal.tsx`). After a pause, the animation carries on from where it was instead of leaping ahead.
8. The city is drawn with two pixels for each point of the screen, so thin lines do not flicker when the camera moves. Two surfaces never share the same place, because they would flash through each other: `tests/shapes.test.ts` checks every shape for this. Repeating patterns on walls are averaged over each pixel (`cityRepeat` in `buildingMaterial.ts`). The app times its own frames (`smoothness.ts`). If it draws fewer than about 45 frames a second for three seconds, it draws the city with fewer pixels, one step at a time. If fewer pixels do not help, it goes back to full sharpness.

## The preloaded repos

`npm run showcase` downloads the three preloaded repos again, into `public/showcase/`. It uses 2 GitHub API requests per repo, plus one download of the repo's source archive to read its imports (the download does not count toward the limit). Without a token GitHub allows 60 API requests an hour. To raise that, set `GITHUB_TOKEN` in your terminal before running it.

## Choices made along the way

These were judgment calls, easy to change:

- **Preloaded repos:** `pallets/flask` (small), `vitejs/vite` (medium, shown first) and `react/react` (large). Edit `src/github/showcase.ts` and run `npm run showcase` to change them.
- **Visual style:** a clean, stylized night city rather than a realistic one.
- **No glow post-processing.** The usual library for it (`postprocessing`) does not yet support the version of Three.js this project uses, so glow is done with simple soft sprites instead.
- **What counts as a test, doc, style, utility, tool, generated file, sector or landmark** is decided from the path alone, in `src/city/fileKinds.ts`, `sectors.ts` and `landmarks.ts`. They are lists of common folder and file names, so an unusual repo layout can be misread. Add to the lists there.
- **Lines of code are an estimate**, as explained above. Exact counts would need the file contents, which is a job for a small analysis server that does not exist yet.
- **Text on screen follows ASD-STE100 (Simplified Technical English):** short sentences, active voice, simple tenses, no contractions, and one word for each meaning.
- **Examples, demos, playgrounds and templates are show homes, not sectors**, even when they have a `package.json`, and a `main.js` inside one is not an entry point. Otherwise a repo like vite would show ninety "packages" that are really demos. An app that lives in `apps/` or `packages/` is still a product, whatever it is called.
- **Sector borders are all the same pale color.** A sector is told apart by its name sign, so that color only ever means the language. The ground and the thin borders of folders are plain slate for the same reason.
- **Parks are the one exception to the color rule.** Grass is green, so a park is obvious on sight. The edge of the park has the language's color.
- **Traffic means imports, and nothing else.** Every vehicle is one real import, so a repo whose imports could not be read has empty streets instead of cars that mean nothing.
- **Streetlights, lit windows, red rooftop lights and street widths are decoration.** They are there for atmosphere and the app never claims they mean anything. [IDEAS.md](../IDEAS.md) proposes what each could come to mean.
- **An easter-egg venue is a sign, not a statue.** Only the five whose file does the venue's job have a figure and a shop front too.
- **The easter-egg signs use their own colors.** They have words on them, and the building below keeps the color of its language.
- **Other people's files are treated as hostile.** A link can open anyone's repo, so no name or text in it may crash the page or hold it up. `tests/hostile.test.ts` tries the worst ones.
- **No text is smaller than it can be read.** A sign over a landmark hides below 20 pixels, and the most important ones never get smaller than 23. A name on the ground hides below 11 pixels. The smallest letters are 12.5 pixels in the panels and 11 on the map.
- **Spelling is American** throughout the app and the code.
