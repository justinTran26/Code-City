# Guide to the city

Everything the city shows and what it means, how to use the app, and its limits. For a short introduction, start with the [README](../README.md).

![A small shop's repo as a city at night: blue TypeScript towers, a town hall for package.json, a container dock for the Dockerfile, test towers under construction, and the name of the repo in white letters on a hill.](city.jpg)

## What everything stands for

**The layout**

| In the city | In the codebase |
|---|---|
| Sector: ground with a pale border and a big name sign | A service, app or package: a folder with its own `package.json`, `go.mod`, `Cargo.toml`, `Dockerfile` or similar, or any folder directly inside `services/`, `apps/`, `cmd/`, `packages/`, `libs/` or `crates/` |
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
| Warehouse: low gray shed | Generated or vendored files, such as bundles and snapshots, plus archives, databases and compiled binaries |
| Billboard: a framed picture | Images, fonts, audio, video, PDFs and Office documents. They have no lines of code, so they never tower |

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

The app teaches this itself: the *Tour* walks through each one using real examples from whichever repo is loaded.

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

No AI is used inside the app. See [IDEAS.md](../IDEAS.md) for what people, streetlights and so on could come to mean.

## Using it

- **Load a repo:** paste a link (or just `owner/name`) and press *Show city*, or click one of the preloaded repos. Press *Show a different repo* at the left end of the top bar to get there; the repo's name beside it opens the same panel, with the facts about the loaded repo and the optional GitHub token. A GitHub link pasted in the find box works too.
- **Move around:** drag to turn and tilt the city in 3D, right-drag (or Shift + drag) to slide across it, scroll to zoom toward the pointer. On a touch screen, one finger turns and two fingers zoom and slide.
- **Keyboard:** `W` `A` `S` `D` or the arrow keys move, `Q` and `E` turn, `R` and `F` tilt, `+` and `-` zoom, `0` shows the whole city. Hold Shift to go faster.
- **Go to a place:** click a building or a block to fly to it and see its details. The camera stops low in front of a building, so you see its face and not its roof, and puts it in the part of the window that no panel covers. *Back*, beside the map, takes you to where you were.
- **Minimap:** the small map in the bottom right shows the whole city from above, with the names of the sections that have room for one, the part on screen outlined, and the name of the folder you are over. Click a section to go to it, or drag to slide the view. Its buttons zoom, turn, switch to a straight-down *Top view* and return to the *Full city*. The button in the map's corner enlarges it, so more of the small sections are named, and *?* lists the mouse and keyboard controls. You cannot wander off the edge of the city. A phone has no room for the map.
- **Inspect:** hover for a name. Clicking a building or a district also opens its details.
- **Find a file:** press `/` and type. Enter flies to the top result.
- **Spotlight:** the legend is a row of five buttons in the bottom left: Sectors, Color (language), Shape (kind of file), Landmarks and Traffic. Each opens its part above the row, one at a time, and a second click closes it. The button with the active spotlight gets a pale border. Click any entry in the first four and everything else sinks and goes dark, and only traffic to or from the files left standing stays on the streets. Sectors and landmarks also fly you there. Click it again, or *Show all*, to bring the city back.
- **Follow the imports:** the Traffic tab says what each vehicle means and how many imports were found. Click a file to leave only its own trips on the streets, each also drawn as an arc between the two roofs, and to list what it imports and what imports it. Hover a vehicle to see the import it stands for and its whole route.
- **Take the tour:** one stop for each thing the city shows, using this repo: its biggest sector, the biggest folder in it, its longest source file, its main language, its landmarks, one real file of each kind except examples (a test, a document, a stylesheet, a utility, a script, a config file, a generated file, an image), its most imported file and the traffic to it, its busiest train station, the cones of a file with TODO notes, and a ghost over possible dead code. That is up to nineteen stops. Every stop goes to a different place, and each card is six sentences at most. Stops for things the repo does not have are left out. You set the pace with *Back* and *Next* (or the arrow keys), and Escape ends it. The button in the top bar is highlighted for first-time visitors.
- **Stop animation:** stops all motion and only redraws when something changes, which saves battery. The button then says **Start animation**. On a phone it is the small button below the top bar. This is the default if your system is set to reduce motion.

### Limits

- Made for public repos. The files of a private repo cannot be read, so it would have no traffic.
- GitHub allows 60 requests an hour without a token. Each new repo costs 2. The optional token field raises the limit to 5,000; the token is kept only in your browser's storage and sent only to `api.github.com`. Make a new token for this and give it no permissions: it needs none to read public repos.
- Each repo is saved in the browser for 24 hours, so reloads cost nothing. A repo too big for the browser's storage (about 5 MB) is asked for again each time.
- If the repo in a shared link cannot be loaded, the sample city stands in for it. The address stays as it was, so a reload tries again.
- Repos too big for GitHub to list in one go show a "too large" message.
- At most 20,000 files are drawn. In bigger repos the smallest files are left out, but never the manifests and landmarks, and the repo panel says how many.
- Traffic comes from reading `import` lines, so it knows which file imports which, not which function calls which.
  - Imports are read in JavaScript and TypeScript (including Vue, Svelte and Astro files), Python, Go, and CSS, Sass and Less. Files in other languages have no traffic.
  - Only imports of files in the same repo count. Imports of outside packages go nowhere in the city.
  - The preloaded repos and the sample were read in full. For a repo you paste, the browser reads its 300 biggest source files in the background (from `raw.githubusercontent.com`, which does not use up the 60 requests), so a big repo shows only part of its traffic. The Traffic tab says how many files were read. Before those, it reads up to 100 `package.json` and `go.mod` files, because they give the real names of the packages in the repo. If the connection fails on the way, the city shows the traffic it found, the Traffic tab says so, and nothing is saved, so the next visit reads the files again.
  - TODO notes are counted in the same files, thus only in the files that were read. Notes in Markdown files do not count.
  - Dead code is only looked for in JavaScript, TypeScript and Python, and only if every file that could use another one was read: all source files (at most 300 for a repo you paste), and up to 200 web pages, templates, Dockerfiles, shell scripts, workflows, notebooks, settings and READMEs. One such file over 400 KB is enough to show no ghosts at all, unless it is plain data (JSON, YAML, XML or SQL) or in a `build/` folder. Files that start on their own (entry points, pages, tests, scripts, configuration, migrations, anything with a `#!` line or a Python `__main__` check) are never called dead. A file that is only loaded by a name put together while the program runs can still get a ghost by mistake.
  - Files over 400 KB, minified files and anything in `node_modules/`, `vendor/`, `dist/` or `build/` are not read.
  - Go files in the same package use each other without an import, so they show no traffic between them. A Go import leads to one file standing for the whole package.
  - Cars and buses take the shortest way along the streets, in either direction. At most 260 are out at once; they take turns through all the imports.
  - At most 8 train lines are drawn at once: the ones with the most imports. The Traffic tab says how many there are in all. Select a file or spotlight a sector to see the lines of that file or sector.

![The vite repo as a city: 3,072 files, with its own package in front, a train line along the edge, and hundreds of small example projects behind.](vite.jpg)
