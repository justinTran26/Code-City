/** Maps a file extension to a language name and building color. */

export type Language = { name: string; color: string }

const OTHER: Language = { name: 'Other', color: '#7c8698' }

/** Each language once, with every extension that counts as it. */
const LANGUAGES: [name: string, color: string, extensions: string][] = [
  ['TypeScript', '#4f8ff7', 'ts tsx mts cts'],
  ['JavaScript', '#f2d94e', 'js jsx mjs cjs'],
  ['Python', '#6cc24a', 'py pyi pyx'],
  ['Go', '#45c8e0', 'go'],
  ['Rust', '#d98a5b', 'rs'],
  ['Java', '#e8604f', 'java'],
  ['Kotlin', '#b98cf7', 'kt kts'],
  ['C', '#8fa8c8', 'c h'],
  ['C++', '#f0649b', 'cc cpp cxx hpp hh hxx ipp tpp inl ino cu cuh'],
  ['C#', '#3fb27a', 'cs cshtml razor'],
  ['Ruby', '#e5486a', 'rb erb'],
  ['PHP', '#8e96e0', 'php'],
  ['Swift', '#ff8f57', 'swift'],
  ['Shell', '#a5e06a', 'sh bash zsh fish ps1 psm1 bat cmd'],
  ['Vue', '#41b883', 'vue'],
  ['Svelte', '#ff6a3d', 'svelte'],
  ['CSS', '#a06bf0', 'css scss sass less styl pcss sss wxss'],
  ['HTML', '#f0703c', 'html htm'],
  ['JSON', '#3cc9b0', 'json json5 jsonc webmanifest code-workspace'],
  ['YAML/TOML', '#d6ac4c', 'yml yaml toml ini cfg conf xml'],
  ['Markdown', '#c9d3e3', 'md mdx markdown'],
  ['Text', '#9aa7bd', 'txt rst adoc csv tsv log'],
  ['SQL', '#e3c07a', 'sql'],
  ['Dart', '#40c4ff', 'dart'],
  ['Elixir', '#a97bd1', 'ex exs'],
  ['Scala', '#e0524c', 'scala sc'],
  ['Lua', '#6a7fe8', 'lua'],
  ['Terraform', '#8b6fe0', 'tf tfvars hcl'],
  ['Protobuf', '#c7d36a', 'proto'],
  ['GraphQL', '#e84fb0', 'graphql gql'],
  ['Astro', '#ff7a45', 'astro'],
  ['Zig', '#f7a41d', 'zig'],
  ['Haskell', '#9d7cd8', 'hs lhs'],
  ['OCaml', '#ee8a2a', 'ml mli'],
  ['F#', '#5ab4f0', 'fs fsi fsx'],
  ['Clojure', '#7fcf5a', 'clj cljs cljc edn'],
  ['Erlang', '#d6456f', 'erl hrl'],
  ['Gleam', '#ffaff3', 'gleam'],
  ['Elm', '#60b5cc', 'elm'],
  ['PureScript', '#8a93a8', 'purs'],
  ['ReScript', '#e6595e', 're rei res resi'],
  ['CoffeeScript', '#b98a62', 'coffee'],
  ['Objective-C', '#5f9cff', 'm mm'],
  ['Perl', '#5fa8c4', 'pl pm'],
  ['R', '#4f94d8', 'r rmd'],
  ['Julia', '#a878c8', 'jl'],
  ['Fortran', '#8e6fc0', 'f f90 f95 f03 for'],
  ['Groovy', '#5fb0c8', 'groovy gradle'],
  ['Nim', '#ffe05a', 'nim nims'],
  ['Crystal', '#c4ccd8', 'cr'],
  ['Pascal', '#d8c85a', 'pas dpr'],
  ['Visual Basic', '#a08ae0', 'vb vbs bas'],
  ['Solidity', '#b0b8c8', 'sol'],
  ['Move', '#4fb8a8', 'move'],
  ['Nix', '#7eb0e6', 'nix'],
  ['Tcl', '#d8a860', 'tcl'],
  ['Emacs Lisp', '#c07ae0', 'el'],
  ['Lisp', '#6ac0a0', 'lisp lsp cl scm rkt ss'],
  ['Vim script', '#4faa6a', 'vim'],
  ['GDScript', '#5a9ad0', 'gd'],
  ['Shader', '#78a8d8', 'glsl vert frag wgsl hlsl metal shader'],
  ['Assembly', '#a88a5a', 'asm s wat'],
  ['Verilog', '#c8b8f0', 'v sv vh svh'],
  ['VHDL', '#b8a0d8', 'vhd vhdl'],
  ['CMake', '#d86a5a', 'cmake'],
  ['Starlark', '#7ad080', 'bzl bazel star'],
  ['Template', '#e89a5a', 'hbs handlebars mustache ejs pug jade njk jinja jinja2 j2 liquid twig haml slim tmpl gotmpl'],
  ['Notebook', '#f0a050', 'ipynb'],
  ['Image', '#f06ba8', 'png jpg jpeg gif svg webp ico icns avif bmp tif tiff psd heic heif'],
  ['Font', '#e7a3ff', 'woff woff2 ttf ttc otf eot'],
  ['Media', '#ff9f6b', 'mp3 mp4 wav ogg webm mov m4a m4v aac opus flac avi mkv pdf doc docx xls xlsx ppt pptx'],
  [
    'Binary',
    '#6f7a8c',
    'zip gz tgz tar bz2 xz 7z rar zst jar whl apk aab ipa dmg iso deb rpm wasm bin exe dll so dylib class o a pyc ' +
      'db sqlite sqlite3 parquet npy npz pkl pickle onnx pt pth h5 safetensors tflite keystore jks p12 pfx fbx glb blend',
  ],
]

/** Names above that are not programming languages. Used when the app needs "real code" (the tallest source file, say). */
const NOT_CODE = new Set(['Other', 'Notebook', 'JSON', 'YAML/TOML', 'Markdown', 'Text', 'Image', 'Font', 'Media', 'Binary'])

/** Pictures, fonts, sound, video and office documents. Like the languages above called "Binary", they are not text, so they have no lines of code. */
const ASSETS = new Set(['Image', 'Font', 'Media'])

export function isAsset(language: Language): boolean {
  return ASSETS.has(language.name)
}

/**
 * Roughly how many bytes one line takes in each language. GitHub's file list
 * gives sizes but not line counts, and fetching every file to count its lines
 * would cost one API call per file. So lines are estimated: size divided by
 * the typical length of a line. Good enough to compare buildings, and always
 * labeled as an estimate in the app.
 */
const BYTES_PER_LINE: Record<string, number> = {
  TypeScript: 36,
  JavaScript: 36,
  Python: 36,
  Go: 27,
  Rust: 34,
  Java: 38,
  Kotlin: 36,
  C: 30,
  'C++': 32,
  'C#': 38,
  Ruby: 28,
  PHP: 34,
  Swift: 35,
  Shell: 28,
  Vue: 30,
  Svelte: 30,
  CSS: 22,
  HTML: 40,
  JSON: 24,
  'YAML/TOML': 24,
  Markdown: 55,
  Text: 50,
  SQL: 35,
}
const TYPICAL_BYTES_PER_LINE = 32

/** An estimate of how many lines a text file has. Null for assets, which have none. */
export function estimateLines(sizeBytes: number, language: Language): number | null {
  if (isAsset(language) || language.name === 'Binary') return null
  if (sizeBytes <= 0) return 0
  return Math.max(1, Math.round(sizeBytes / (BYTES_PER_LINE[language.name] ?? TYPICAL_BYTES_PER_LINE)))
}

export function isProgrammingLanguage(language: Language): boolean {
  return !NOT_CODE.has(language.name)
}

const BY_EXTENSION = new Map<string, Language>()
for (const [name, color, extensions] of LANGUAGES) {
  const language = { name, color }
  for (const extension of extensions.split(' ')) BY_EXTENSION.set(extension, language)
}

export function languageOf(fileName: string): Language {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return OTHER // no extension, or a dotfile such as ".gitignore"
  return BY_EXTENSION.get(fileName.slice(dot + 1).toLowerCase()) ?? OTHER
}
