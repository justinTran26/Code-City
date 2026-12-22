# Codebase City

Paste a GitHub repo link and fly through it as a 3D city at night. The city is laid out the way a developer thinks about a repo: services and packages are sectors, folders are blocks, files are buildings, and the files and folders everyone knows by name look like what they are.

**[Open Codebase City](https://justintran26.github.io/Code-City/)** in your browser. There is nothing to install.

![A small shop's repo as a city at night: blue TypeScript towers, a town hall for package.json, a container dock for the Dockerfile, test towers under construction, and the name of the repo in white letters on a hill.](docs/city.jpg)

- **See the shape of a repo at once.** The height of a building is its length in lines of code, its color is the language, and its shape is the kind of file: tests are building sites, docs are parks, a `README` is a library.
- **Follow the imports.** Every car, bus and train is one real import, on its way from the file that imports to the file it imports.
- **Take the tour.** It explains the city with real examples from the repo you loaded.
- **No server and no AI.** The app runs in your browser and reads public files from GitHub.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer (check with `node -v`).

```bash
npm install
npm run dev
```

Then open the address shown in the terminal (usually http://localhost:5173), and paste a repo such as `pallets/flask`.

| Command | What it does |
|---|---|
| `npm run dev` | Start the local dev server with live reload |
| `npm run build` | Type-check and build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Check the code with oxlint |
| `npm test` | Run the unit tests (vitest) |
| `npm run showcase` | Re-download the three preloaded repos into `public/showcase/` |

`npm run showcase` uses 2 GitHub API requests per repo, plus one download of the repo's source archive to read its imports (the download does not count toward the limit). Without a token GitHub allows 60 API requests an hour. To raise that, set `GITHUB_TOKEN` in your terminal before running it.

![The vite repo as a city: 3,069 files, with its own package in front, a train line along the edge, and hundreds of small example projects behind.](docs/vite.jpg)

## What everything stands for

**The layout**

| In the city | In the codebase |
|---|---|
| Sector: ground with a pale border and a big name sign | A service, app or package: a folder with its own `package.json`, `go.mod`, `Cargo.toml`, `Dockerfile` or similar, or any folder directly inside `services/`, `apps/` or `packages/` |
| Raised block with a name on its front edge | Folder. Blocks on top of it are the folders inside |
| Building | One file |
| Taller building | More lines of code (estimated from file size, see below) |
| Building color | Programming language |

**The kind of file** (its shape)

| In the city | In the codebase |
|---|---|
| Building site: a half-built tower with scaffolding up its walls and a bare steel frame on top | Tests. A `tests` folder is fenced off, and a big one has a swinging crane and a site office |
| Park: lawn with trees | Documentation |
| Mural: walls painted in bold blocks of color | Stylesheets and themes |
| Power pylon on the roof | Utilities and helpers (`utils/`, `helpers/`) |
| Workshop: a roller door, and a hammer and wrench on the roof | Scripts and tooling (`scripts/`, `tools/`, shell scripts, Makefiles) |
| Control box: a low dark cabinet with sliders on top | Config: `tsconfig.json`, `*.config.*`, dotfiles, YAML and TOML, data files in a `config/`, `conf/` or `settings/` folder, and everything in a `config/` folder at the top of a project |
| Show home: pale walls, a white frame and a red flag | Examples, demos, playgrounds and starter templates. They show the product off, but they are not the product |
| Warehouse: low gray shed | Generated or vendored files, such as bundles and snapshots, plus archives and compiled binaries |
| Billboard: a framed picture | Images, fonts, audio, video and PDFs. They have no lines of code, so they never tower |

**The sign on the hill** shows the name of the repo in big white letters, like the one above Hollywood. It stands behind the city, seen from the opening view, and the hill is higher when tall buildings would hide it. Click it to see the details of the whole repo. When you turn the city around, so that the sign would stand between you and the buildings, it sinks into the ground.

**Landmarks** (files every developer knows by name; each has its own building)

| In the city | In the codebase | Why |
|---|---|---|
| Library, with an open book on the roof | `README` | Where you go to read up |
| Courthouse | `LICENSE` | The law of the repo |
| Town hall, with a clock tower | The manifest: `package.json`, `pyproject.toml`, `go.mod`... | Registers the project and what it depends on |
| Vault, with a padlock | Lockfile | Dependency versions, locked away |
| Container dock | `Dockerfile`, `docker-compose.yml` | Docker ships containers. The crane loads them onto the Docker whale |
| Factory | CI workflows | The assembly line every change goes through |
| Control room, with a panel of sliders | The main config file: `tsconfig.json`, `*.config.*`, `.eslintrc`... | The sliders and switches that set how the code is built and checked |
| City gate | Entry point: `main.*`, `manage.py`, or a package's `index.*` / `lib.rs` | The way in: where the program starts |

Every landmark carries a name sign with the real file name on it. Each project (the repo itself, and every sector) gets at most one of each landmark, picked by the best-known name nearest the top: one town hall, one control room, one factory. Any further config or CI files are drawn as ordinary control boxes and workshops, so a big repo does not fill up with town halls. A landmark is counted and spotlighted as a landmark, not as its kind: a README is a library, not one of the parks.

**Roadworks and dead code** (what the text of the files says)

| In the city | In the codebase |
|---|---|
| Traffic cones and an orange sign in front of a building, such as "TODO 12" | The file has 12 lines with a `TODO` or `FIXME` note in a comment. More notes, more cones (five at most) |
| A ghost over the roof | The app found no file that imports or starts this file, so it can be dead code. It is only shown when the app has read every file that could use it: all source files, and also the web pages, Dockerfiles, scripts and settings |

**Traffic** (which file uses which)

| In the city | In the codebase |
|---|---|
| Any vehicle | One file importing another. It sets out from the file that imports and arrives at the file it imports |
| Car | An import between two files in the same project |
| Bus | An import of one of the most imported files: the ten that the most other files import, if at least five do |
| Train | An import from one project (sector) into another |
| Raised track with arrows | A train line: "web imports ui". It runs from the station of the project that imports to the station of the project it imports, and trains only run that way. A line with more imports has more trains. Files outside every project use the station of their top-level folder |
| Train station | Where the train lines of one project start and end. A train leaves from inside the hall of one station and stops inside the hall of the other. Point at a station to see where its trains come from and go to |
| Beam of light on a roof | A trip starts here (the beam shoots up) or ends here (it drops onto the roof) |
| An arc from one roof to another, with lights running along it | Shown when you select a file: one arc for each file it imports and each file that imports it. Everyone else's traffic clears off the streets until you close the details |

Hover a vehicle to see which import it is and its whole route, from roof to roof. Hover a track to see which two projects it joins and how many imports it carries. Click a vehicle to select the importing file. A file's details list what it imports and what imports it. Vehicles are pale and never use a language color. Streets with no traffic mean no imports were found, not that the code is unused (the ghost marks that): see the limits below.

Tests, utilities and the rest are recognized by file and folder name only. Tests written inside a source file (Rust's `#[cfg(test)]`, say) do not show.

The app teaches this itself: The *Tour* walks through each one using real examples from whichever repo is loaded.

### Easter eggs

Some files bring a small character or object with them. They are for fun and change nothing about what a building means. Click the file and its details say which egg it has and why. They are found by file name only, except for King Kong (the length of the file) and the ghost over dead code (what the files import).

| In the city | Next to |
|---|---|
| A little orange alien (three of them for the agent files) | Every Markdown document (not test snapshots or examples). `CLAUDE.md`, `AGENTS.md` and anything in a `.claude/` folder draw a crowd |
| A whale with containers on its back, in the water of a dock or in a small pool | `Dockerfile`, `docker-compose.yml`, `.dockerignore` |
| A ghost, floating over the roof | Two things. Anything named `legacy`, `deprecated`, `obsolete` or `old`, including everything in a folder with such a name. And dead code: a file that no other file imports or starts |
| A robot | `robots.txt`, Dependabot and Renovate config, files with `bot` in the name |
| A ladybug | Names that admit to a `bug`, `hack`, `hotfix` or `workaround` |
| A rubber duck | Names with `debug` in them |
| A rocket, which takes off now and then and lands on its pad again | `deploy`, `release`, `publish` and `launch` scripts. On a Friday it stays on the ground, beside the sign "No deploy on Friday" |
| King Kong. He climbs the tower, pulls himself onto the roof, roars and beats his chest. Click him to select the file | The tallest building of the city, if its file has more than 5,000 lines |
| A house that is only a dotted outline, with the sign "Nothing to see here" | `.gitignore` |
| A sign that says "COPY", and of which file | Copied files: `Button copy.tsx`, `Copy of Button.tsx`, `report_final_v2.py`, `config.yml.bak`. A name that could be meant, such as `api_v2.py`, counts only if `api.py` is beside it. The details name the original |
| A golden key | `.env` files, keys and certificates |
| Database barrels | `.sql`, `.prisma` and SQLite files |
| A gopher, a crab, a snake, a cup of coffee, a ruby | `go.mod`, `Cargo.toml`, Python project files, `pom.xml` / `build.gradle`, `Gemfile` |
| A stack of coins | `FUNDING.yml`, and names with `sponsor`, `billing`, `invoice` or `pricing` |
| A black hole, turning slowly overhead | A committed `node_modules/` or `vendor/` folder |

A few files are marked as the buildings every town has. The file stays the building it was (same height, same color, same shape), and gets a sign on the front edge of its roof. In a park the sign stands on the lawn. Every sign has the same three parts: a big picture, the name in capital letters, and below that the name of the file, with the word that brought the sign there in yellow. So `SECURITY.md` says "POLICE", with **SECURITY** lit up. Click a sign to select its file. Each project (the repo itself, and every sector) gets at most one of each, picked by the clearest name nearest the top.

| The sign says | The picture | The file that gets it |
|---|---|---|
| POLICE | A gold badge under a red and blue light bar | `SECURITY.md`, `CODEOWNERS`, names with `security` or `audit` |
| FIRE STATION | A flame | `incident`, `oncall`, `runbook`, `alert`, `postmortem` |
| HOSPITAL | A red cross | `health`, `healthcheck`, `doctor`, `diagnostics`, `heartbeat` |
| TRAIN STATION | The front of a train | `routes`, `router`, `routing`, `urls` |
| GROCERY STORE | A full shopping cart | `store`, `cart`, `inventory`, `catalog`, `shop` |
| MOVIES | A clapperboard | `*.stories.*`, `demo`, `video`, and video files |
| SCHOOL | A graduation cap | `CONTRIBUTING`, `tutorial`, `guide`, `onboarding` |
| MUSEUM | A building with columns | `CHANGELOG`, `HISTORY`, `archive` |
| EMBASSY | A globe | `i18n`, `locale`, `translation`, `intl` |
| LIGHTHOUSE | A striped lighthouse | `logger`, `logging`, `metrics`, `telemetry`, `monitoring` |
| BANK | A gold coin | `payment`, `billing`, `invoice`, `stripe`, `wallet` |
| POST OFFICE | An envelope | `mail`, `email`, `notification`, `webhook`, `sms` |
| CLOCK TOWER | A clock | `cron`, `scheduler`, `schedule`, `timer` |
| CHECKPOINT | A stop sign over a barrier | `auth`, `login`, `oauth`, `middleware`, `permissions` |
| LAB | A flask | `experimental`, `experiment`, `bench`, `benchmark` |

The last five have more than a sign, because there the file's job really is the venue's job: the payments code handles the money, and the mailer sends the messages. They also have a small figure beside the sign (a piggy bank, an envelope, a clock, a stop sign, a flask) and a shop front at street level, such as the golden doors and the armored truck of the bank. That is one flag (`full`) per venue in `src/city/venues.ts`.

A file named `index`, `main` or `__init__` speaks for its folder, so `router/index.ts` is the train station. Test files, landmarks and warehouses never get one.

There are secret codes too. The Konami code (up, up, down, down, left, right, left, right, B, A) sets off fireworks, and the search box answers a few things that are not files: try `42`, `sudo`, `git blame` or `hello world`. Type `friday` to see the Friday rule on any day, and `monday` to end it.

No AI is used inside the app. See [IDEAS.md](./IDEAS.md) for what people, streetlights and so on could come to mean.

## Status

| Milestone | State |
|---|---|
| M0 Fake city | Done |
| M1 Real repos | Done: paste any public GitHub repo |
| M2 Interaction | Done: hover tooltip, click for details and a GitHub link |
| M3 Readability | Done: district names, language legend and filter, search and fly-to-file |
| M4 Ship v1 | Done: three showcase repos are preloaded, and the app is online |

The city also has a night look (lit windows, streetlights), traffic that shows which file imports which, a rise animation when a city loads, sectors for services and packages, a shape for each kind of file, landmark buildings, a guided tour, and shareable links (`?repo=owner/name&file=path`).

## Using it

- **Load a repo:** paste a link (or just `owner/name`) and press *Show city*, or click one of the preloaded repos. Press *Show a different repo* at the left end of the top bar to get there; the repo's name beside it opens the same panel, with the facts about the loaded repo and the optional GitHub token. A GitHub link pasted in the find box works too.
- **Move around:** drag to turn and tilt the city in 3D, right-drag (or Shift + drag) to slide across it, scroll to zoom toward the pointer. On a touch screen, one finger turns and two fingers zoom and slide.
- **Keyboard:** `W` `A` `S` `D` or the arrow keys move, `Q` and `E` turn, `R` and `F` tilt, `+` and `-` zoom, `0` shows the whole city. Hold Shift to go faster.
- **Go to a place:** click a building or a block to fly to it and see its details. The camera stops low in front of a building, so you see its face and not its roof, and puts it in the part of the window that no panel covers. *Back*, beside the map, takes you to where you were.
- **Minimap:** the small map in the bottom right shows the whole city from above, with every section named, the part on screen outlined, and the name of the folder you are over. Click a section to go to it, or drag to slide the view. Its buttons zoom, turn, switch to a straight-down *Top view* and return to the *Full city*. The button in the map's corner enlarges it, so the small sections are named too, and *?* lists the mouse and keyboard controls. You cannot wander off the edge of the city.
- **Inspect:** hover for a name. Clicking a building or a district also opens its details.
- **Find a file:** press `/` and type. Enter flies to the top result.
- **Spotlight:** the legend is a row of five buttons in the bottom left: Sectors, Color (language), Shape (kind of file), Landmarks and Traffic. Each opens its part above the row, one at a time, and a second click closes it. The button with the active spotlight gets a pale border. Click any entry in the first four and everything else sinks and goes dark, and only traffic to or from the files left standing stays on the streets. Sectors and landmarks also fly you there. Click it again, or *Show all*, to bring the city back.
- **Follow the imports:** the Traffic tab says what each vehicle means and how many imports were found. Click a file to leave only its own trips on the streets, each also drawn as an arc between the two roofs, and to list what it imports and what imports it. Hover a vehicle to see the import it stands for and its whole route.
- **Take the tour:** one stop for each thing the city shows, using this repo: its biggest sector, the biggest folder in it, its longest source file, its main language, its README and the other landmarks, then one real file of each kind (a test, an example, a document, a stylesheet, a utility, a script, a config file, a generated file, an image), and last its most imported file and the traffic to it. That is up to seventeen stops. Every stop goes to a different place, close enough to see the building it describes, and each card is six sentences at most. Stops for things the repo does not have are left out. The details panel stays closed during the tour, so the card is the only thing to read. You set the pace with *Back* and *Next* (or the arrow keys), and Escape ends it. It starts from the top bar, where the button is highlighted for first-time visitors.
- **Stop animation:** stops all motion and only redraws when something changes, which saves battery. The button then says **Start animation**. This is the default if your system is set to reduce motion.

### Limits

- Made for public repos. The files of a private repo cannot be read, so it would have no traffic.
- GitHub allows 60 requests an hour without a token. Each new repo costs 2. The optional token field raises the limit to 5,000; the token is kept only in your browser's storage and sent only to `api.github.com`. Make a new token for this and give it no permissions: it needs none to read public repos.
- Each repo is saved in the browser for 24 hours, so reloads cost nothing. A repo too big for the browser's storage (about 5 MB) is asked for again each time.
- If the repo in a shared link cannot be loaded, the sample city stands in for it. The address stays as it was, so a reload tries again.
- Repos too big for GitHub to list in one go show a "too large" message.
- At most 20,000 files are drawn. In bigger repos the smallest files are left out, and the repo panel says how many.
- Traffic comes from reading `import` lines, so it knows which file imports which, not which function calls which.
  - Imports are read in JavaScript and TypeScript (including Vue, Svelte and Astro files), Python, Go, and CSS, Sass and Less. Files in other languages have no traffic.
  - Only imports of files in the same repo count. Imports of outside packages go nowhere in the city.
  - The preloaded repos and the sample were read in full. For a repo you paste, the browser reads its 300 biggest source files in the background (from `raw.githubusercontent.com`, which does not use up the 60 requests), so a big repo shows only part of its traffic. The Traffic tab says how many files were read. Before those, it reads up to 100 `package.json` and `go.mod` files, because they give the real names of the packages in the repo. If the connection fails on the way, the city shows the traffic it found, the Traffic tab says so, and nothing is saved, so the next visit reads the files again.
  - TODO notes are counted in the same files, thus only in the files that were read. Notes in Markdown files do not count.
  - Dead code is only looked for in JavaScript, TypeScript and Python, and only if every file that could use another one was read: all source files (at most 300 for a repo you paste), and up to 200 web pages, templates, Dockerfiles, shell scripts, workflows, notebooks, settings and READMEs. One such file over 400 KB is enough to show no ghosts at all. Files that start on their own (entry points, pages, tests, scripts, configuration, migrations, anything with a `#!` line or a Python `__main__` check) are never called dead. A file that is only loaded by a name put together while the program runs can still get a ghost by mistake.
  - Files over 400 KB, minified files and anything in `node_modules/`, `vendor/`, `dist/` or `build/` are not read.
  - Go files in the same package use each other without an import, so they show no traffic between them. A Go import leads to one file standing for the whole package.
  - Cars and buses take the shortest way along the streets, in either direction. At most 260 are out at once; they take turns through all the imports.
  - At most 8 train lines are drawn at once: the ones with the most imports. The Traffic tab says how many there are in all. Select a file or spotlight a sector to see the lines of that file or sector.

## How the code is organized

```
src/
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
    tour.ts               The guided tour's stops, written for the loaded repo
    City.tsx              Draws districts, borders, fences and buildings, hover and selection
    buildingMaterial.ts   The building look: windows, half-built test towers, murals, control boxes, show homes, rise and sink animations
    picking.ts            Fast "which building is under the mouse?"
    picks.ts              Which buildings and folders are marked as selected
    Marks.tsx             The pale yellow mark on what is selected: an outline, or a frame on the ground, with a beam of light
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
tests/                      Unit tests for the non-visual logic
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
- **Streetlights, lit windows, red rooftop lights and street widths are decoration.** They are there for atmosphere and the app never claims they mean anything. [IDEAS.md](./IDEAS.md) proposes what each could come to mean.
- **An easter-egg venue is a sign, not a statue.** Only the five whose file does the venue's job have a figure and a shop front too.
- **The easter-egg signs use their own colors.** They have words on them, and the building below keeps the color of its language.
- **Other people's files are treated as hostile.** A link can open anyone's repo, so no name or text in it may crash the page or hold it up. `tests/hostile.test.ts` tries the worst ones.
- **Spelling is American** throughout the app and the code.

## Credits

Built with [React](https://react.dev), [Three.js](https://threejs.org), [React Three Fiber](https://github.com/pmndrs/react-three-fiber), [drei](https://github.com/pmndrs/drei) and [d3-hierarchy](https://github.com/d3/d3-hierarchy).

The preloaded cities show the file lists of [Flask](https://github.com/pallets/flask), [Vite](https://github.com/vitejs/vite) and [React](https://github.com/react/react). Some easter eggs are small tributes to symbols that developers know, such as the Docker whale, the Go gopher (designed by Renee French) and Claude. The names and symbols belong to their owners, and this project is not connected with them.
