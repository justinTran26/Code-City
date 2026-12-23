# Codebase City — what could everything in the city mean?

A brainstorm of city things (people, cars, parks, cranes, weather…) and what each could stand for in a code repository.

**Two rules that every idea here respects:** no AI inside the app, and only free GitHub API calls.

## The test for a good metaphor

1. **You can guess it.** Fire means trouble. A crane means building work. If it needs a paragraph to explain, drop it.
2. **It shows an outlier.** The point of a city is spotting the odd one out: the one tower, the one burning block, the one dead street.
3. **It earns a legend entry.** If it is not worth a line in the legend, it is decoration. Decoration is fine, but keep it quiet.
4. **Few at a time.** The first aim was five live meanings at most. Today there are more: nine shapes and eight landmarks on top of sector, folder, height and color. That only works because each one is a thing a developer already knows by name, and because the legend shows one group at a time. New *kinds* of meaning (activity, people, age) still belong behind a toggle.

## What is on screen today

| Thing | Means | Status |
|---|---|---|
| Sector (pale border, big name sign) | A service, app or package | Data |
| District slab | One folder (nested slabs = nested folders) | Data |
| Building | One file | Data |
| Building height | Lines of code, estimated from file size | Data (estimate) |
| Building color | Programming language | Data |
| Name painted on the ground | Folder or sector name | Data |
| Building site (half-built towers with a steel frame on top, striped fence, crane, site office) | Tests | Data |
| Park with trees | Documentation | Data |
| Mural (painted walls) | Stylesheets and themes | Data |
| Power pylon on a roof | Utility or helper file | Data |
| Workshop: roller door, hammer and wrench on the roof | Script or tooling file | Data |
| Control box: low dark cabinet with sliders on top | Config file | Data |
| Show home: pale walls, white frame, red flag | Example, demo, playground or template file | Data |
| Warehouse | Generated or vendored file | Data |
| Billboard | Image, font or media file | Data |
| Library, courthouse, town hall, vault, container dock, factory, control room, city gate, each with a name sign over it | README, LICENSE, manifest, lockfile, Dockerfile, CI workflow, config, entry point | Data |
| Avenue width | Nothing. Streets higher up the folder tree happen to be wider | Decoration |
| Red light on a rooftop | Nothing. The tallest towers get one, as real towers do | Decoration |
| Car, bus or train | One file importing another: a car inside one project, a bus to one of the most imported files, a train from one project into another, on a raised track that joins the two. Select a file and only its trips are left, each also drawn as an arc between the two roofs | Data |
| Lit windows | Nothing yet | Decoration |
| Streetlights, lane markings | Nothing yet | Decoration |
| Stars | Nothing yet | Decoration |
| Mascots: aliens by Markdown files, a whale by a Dockerfile, a ghost over anything `legacy`, and a dozen more | Easter eggs, picked by file name. The file's details say which and why | Easter egg |
| A small sign board on the roof: police station, hospital, train station and seven more. A figure on the roof and a shop front at street level for the five where the file does the venue's job: bank, post office, clock tower, checkpoint, laboratory | Easter eggs, picked by file name, one of each per project. The file's details say which and why | Easter egg |
| Fireworks | The Konami code, or `hello world` typed into search | Easter egg |

Everything marked Data is in the legend or the tour. Easter eggs are left out of both on purpose, and are listed in the [guide](docs/guide.md). Everything marked Decoration is there for atmosphere and the app never claims it means anything. The guided tour (the *Tour* button) walks through it using real examples from the loaded repo.

More landmarks that would fit the same pattern: `.env.example` as a guard post, database migrations as a railway line (each one a carriage, in order). The museum (`CHANGELOG`), police station (`SECURITY.md`), school (`CONTRIBUTING`) and train station (`routes`) from this list are now easter eggs: see `src/city/venues.ts`.

How a file's kind is decided lives in [src/city/fileKinds.ts](./src/city/fileKinds.ts). It only looks at the path, so it costs no extra API calls. When a file matches more than one rule, the order is generated, asset, test, example, docs, style, tool, util, config.

## Group A — works with the data we already have

We already download every file's path and size. These ideas need nothing more, so they cost no extra API calls and no server.

| City thing | Would mean | How we would know |
|---|---|---|
| **Park / green space** — built | Documentation | Folders or files like `docs/` and `*.md`. Drawn as flat green lots instead of towers. (`README` and `LICENSE` have since become landmarks.) |
| **Building sites** — built | Tests | Paths containing `test`, `spec`, `__tests__`. First built as a tree on each test file's roof, but a tree does not say "test" to a developer. Now each test file is a half-built tower (scaffolding below, a bare steel frame on top, a hoist, warning beacons), with a striped fence round a tests folder and a swinging crane and site office at a big one. Trees moved to the parks. |
| **Landmarks** — built | The files every repo has | Eight so far, one building shape each: library (`README`), courthouse (`LICENSE`), town hall (manifest), vault (lockfile), container dock (`Dockerfile`), factory (CI), control room (config), city gate (`main.*`). See `src/city/landmarks.ts`. |
| **Harbor / train station** | Where outside code arrives | Dependency lists and lockfiles (`package-lock.json`, `Cargo.lock`, `go.sum`). Lockfiles at the top of a project are now vaults. A harbor for the dependency list itself is still open. |
| **Warehouse** — built | Code nobody wrote by hand | Generated, bundled or vendored files (`dist/`, `vendor/`, `*.min.js`, `*.snap`), archives and binaries, and lockfiles that are not at the top of a project. Low, wide and windowless. |
| **Gallery / museum** — built | Pictures, fonts, media | Drawn as billboards, by file extension. (The museum is now the easter egg of the `CHANGELOG`.) |
| **Power station / utilities** — built | The machinery that keeps the repo running | CI and tooling config (`.github/`, `Dockerfile`, `*.yml`). Became a factory, a container dock, workshops and control boxes. |
| **Traffic volume** — replaced | How big a folder is | Was built as more cars on the loop around a folder with more files. Replaced by traffic that means imports (see the table at the top): every vehicle is now one file importing another, read from the files themselves. |
| **Streetlight color** | The main language of a district | Tint each district's lights with its most common language color. Lets you read language "neighborhoods" from far away, even at night. |
| **Rooftop sign / spire** | The biggest file in each district | A small crown on one building per district. |
| **Suburbs vs downtown** | Deeply nested vs top-level code | Already half true from the layout. Could be pushed further with lower, sparser lighting far from the center. |

**Built from this group:** parks for docs, building sites for tests, warehouses for generated files, and the town hall (as one of eight landmark buildings). Streetlight color is the next one I would try.

## Group B — needs a little more from GitHub (still free, still no server)

Each of these is one or two extra API requests per repo. Without a token GitHub allows 60 requests an hour, so a handful per city is fine, and results can be cached like the file list already is.

| City thing | Would mean | Extra data | Cost |
|---|---|---|---|
| **Stars in the sky** | GitHub stars | Already downloaded | 0 requests. More stars on the repo, more in the sky. |
| **Population sign** ("Welcome to vite, pop. 1,250") | Number of contributors | Contributor list | 1 request |
| **People on the sidewalks** | Contributors | Contributor list | 1 request. One walking figure per contributor (capped), sized or colored by how much they have committed. Says "how many people live here" at a glance. |
| **Fireworks** | A recent release | Release list | 1 request. Fireworks over the city for a week after a release. |
| **Planes circling** | Open pull requests | Open PR list | 1 request. Each open PR is a plane waiting to land. A crowded sky means a review backlog. |
| **Weather** | Is the build passing? | Latest commit status | 1 request. Clear night = passing. Storm clouds = failing. |
| **Smoke** | Open issues | Issue count | 0 extra requests: it comes back with the repo info we already ask for. Heavier haze over the city when there are many open issues. |
| **City age / founding plaque** | When the repo was created | Creation date | 0 extra requests, same as above |

**My pick from this group:** people for contributors and planes for open pull requests. Both answer questions people actually ask about a repo ("is anyone home?", "is it backed up?") and both are fun to watch.

## Group C — needs commit history (a small analysis server)

These are the richest ideas, but they need to know *which files changed in which commits*. GitHub's API only gives that one commit at a time, which burns through the free limit immediately. A small server could do this, and these ideas are the reason to build it.

| City thing | Would mean | Needs |
|---|---|---|
| **Fire** | Bug hotspot: a file that keeps appearing in "fix" commits | Commit log. |
| **Fire engines / ambulances** | Recent fix commits | Commit log. A fire engine drives to the building each recent fix touched. |
| **Cranes and scaffolding** | Files being changed right now (last 30 days) | Commit log. Shows where the building work is. |
| **Lit windows** | How recently a file was touched | Commit log. The strongest idea on this page: the city lights up where people are working and goes dark where nobody has been for years. It is already drawn, it just needs real data. |
| **Derelict buildings** | Files untouched for years | Commit log. Dark, dusty, maybe boarded up. Finds dead code. |
| **Delivery vans** | Individual commits | Commit log. A van drives from the "home" of its author to each building the commit changed. |
| **People entering buildings** | Who works on what | Commit log. Each contributor walks between the files they edit. A building only one person ever enters is a risk ("what if they leave?"). |
| **Old stone vs new glass** | File age | Commit log. Old files look like old buildings. |
| **Metro lines / bridges** — built | Which files use which (imports) | File contents. Lines between buildings that depend on each other. Now the traffic: cars, buses and trains (see the table at the top). It needed no server, because the browser reads the files itself. |
| **Number of floors** | Exact lines of code | File contents. Height already uses an estimate from file size; exact counts need the analysis server. |
| **Time-lapse** | The repo's whole history | Commit log. Watch the city grow from an empty field, commit by commit. The best demo of all. |

## Ideas I would leave out

- **Weather for code quality** (rain = lint errors and so on). Too abstract; nobody guesses it.
- **Different building shapes per language.** Color already does this job, and mixed shapes look messy.
- **Sound.** Fun, but annoying in a tab you leave open.
- **Anything that scores people** (best/worst contributor). The city should describe the code, not rank humans.

## Suggested order

1. **Done, no new data:** sectors (services and packages), building sites (tests), parks (docs), murals (styles), pylons (utils), workshops (tooling), control boxes (config), show homes (examples), warehouses (generated), billboards (assets), eight landmark buildings, height from estimated lines of code, each in the legend and, except the examples, in the guided tour.
2. **Next, one request each:** people (contributors), planes (open pull requests), stars in the sky (GitHub stars).
3. **After v1 ships and the analysis server exists:** lit windows = recent activity, cranes, fire, then time-lapse.

Step 1 stayed inside v1's rules. Steps 2 and 3 add scope, so they are the owner's call.
