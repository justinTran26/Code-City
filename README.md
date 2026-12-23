# Codebase City

See any public GitHub repo as a 3D city at night. Folders are blocks, files are buildings, and the traffic is real: every car, bus and train is one file importing another.

**[Open the app](https://justintran26.github.io/Code-City/)** (nothing to install)

<a href="https://justintran26.github.io/Code-City/">
  <picture>
    <source type="image/avif" srcset="docs/demo.avif">
    <img src="docs/demo.webp" alt="The sample shop as a city at night. The city rises, then the guided tour goes to a sector, the highest building, the landmarks, the traffic and a train station.">
  </picture>
</a>

## What you see

| In the city | In the codebase |
|---|---|
| Sector with a pale border | A service, app or package |
| Block | A folder |
| Building | A file. A taller building has more lines of code, and its color is the language |
| Shape of a building | The kind of file: a test is a building site, a document is a park, an image is a billboard |
| Landmark | A file every developer knows: the library is the `README`, the courthouse is the `LICENSE` |
| Cars and buses | Imports inside one project. Buses go to the most imported files |
| Trains and stations | Imports from one project to another |
| Traffic cones | `TODO` and `FIXME` notes |
| Ghost over a roof | Possible dead code: no other file imports or starts this file |

The **Tour** button explains all of this in the app, with real examples from the repo you loaded. The [guide](docs/guide.md) has the full list, with the easter eggs.

## What you can do

- **Load a repo:** paste a GitHub link, or start with Flask, Vite or React.
- **Look closer:** click a building to fly to it and see what it imports and what imports it.
- **Find a file:** press `/` and type its name.
- **Filter:** use the legend to show only one sector, language, kind of file or landmark.
- **Share:** the page address opens the same repo and file for anyone you send it to.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/justinTran26/Code-City.git
cd Code-City
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run the unit tests |
| `npm run lint` | Check the code |
| `npm run build` | Type-check and build into `dist/` |

## Good to know

- It runs entirely in your browser. There is no server and no AI.
- It reads public repos only. GitHub allows 60 requests an hour without a token, and each new repo costs 2.
- Imports are read in JavaScript, TypeScript, Python, Go and CSS. For a repo you paste, the app reads the 300 largest source files.
- Lines of code are an estimate from the file size.

## Learn more

- [Guide](docs/guide.md): everything the city shows, the controls and the limits
- [Architecture](docs/architecture.md): how the code is organized and how it works
- [Ideas](IDEAS.md): what else the city could show

## Credits

Built with [React](https://react.dev), [Three.js](https://threejs.org), [React Three Fiber](https://github.com/pmndrs/react-three-fiber), [drei](https://github.com/pmndrs/drei) and [d3-hierarchy](https://github.com/d3/d3-hierarchy).

The preloaded cities show the file lists of [Flask](https://github.com/pallets/flask), [Vite](https://github.com/vitejs/vite) and [React](https://github.com/react/react). Some easter eggs are small tributes to symbols that developers know, such as the Docker whale, the Go gopher (designed by Renee French) and Claude. The names and symbols belong to their owners, and this project is not connected with them.

## License

[MIT](LICENSE). You can use, change and share the code, also in your own projects, if you keep the license text with it.
