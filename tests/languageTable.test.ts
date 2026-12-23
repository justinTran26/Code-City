import { describe, expect, it } from 'vitest'
import { isProgrammingLanguage, languageOf } from '../src/city/languages.ts'

describe('languages', () => {
  it.each([
    ['Main.hs', 'Haskell'],
    ['build.zig', 'Zig'],
    ['Page.astro', 'Astro'],
    ['core.clj', 'Clojure'],
    ['token.sol', 'Solidity'],
    ['AppDelegate.m', 'Objective-C'],
    ['water.glsl', 'Shader'],
    ['index.hbs', 'Template'],
    ['flake.nix', 'Nix'],
    ['main.jl', 'Julia'],
    ['theme.pcss', 'CSS'],
    ['AppIcon.icns', 'Image'],
    ['report.docx', 'Media'],
    ['data.sqlite3', 'Binary'],
    ['model.safetensors', 'Binary'],
  ])('%s is %s', (name, language) => {
    expect(languageOf(name).name).toBe(language)
  })

  it('counts the new ones as code, so that their height is not cut short', () => {
    for (const name of ['Main.hs', 'build.zig', 'Page.astro', 'token.sol']) expect(isProgrammingLanguage(languageOf(name)), name).toBe(true)
  })

  it('still says "Other" for a file it does not know', () => {
    expect(languageOf('thing.unknownext').name).toBe('Other')
  })
})
