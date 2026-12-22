import { describe, expect, it } from 'vitest'
import { parseRepoUrl, sameRepo } from '../src/github/parseRepoUrl.ts'

describe('parseRepoUrl', () => {
  it.each([
    ['vitejs/vite', 'vitejs', 'vite'],
    ['  facebook/react  ', 'facebook', 'react'],
    ['https://github.com/pallets/flask', 'pallets', 'flask'],
    ['http://www.github.com/pallets/flask/', 'pallets', 'flask'],
    ['github.com/vitejs/vite/tree/main/packages/vite', 'vitejs', 'vite'],
    ['https://github.com/vitejs/vite.git', 'vitejs', 'vite'],
    ['git@github.com:vitejs/vite.git', 'vitejs', 'vite'],
    ['https://github.com/vercel/next.js?tab=readme#top', 'vercel', 'next.js'],
  ])('reads %s', (input, owner, repo) => {
    expect(parseRepoUrl(input)).toEqual({ owner, repo })
  })

  it.each([
    '',
    'vite',
    'https://gitlab.com/group/project',
    'gitlab.com/group/project',
    'a/b/c',
    'https://github.com/only-owner',
    '-bad/name',
    'owner/..',
    'owner/has space',
  ])('rejects %j', (input) => {
    expect(parseRepoUrl(input)).toBeNull()
  })

  it('compares repos without caring about letter case', () => {
    expect(sameRepo({ owner: 'ViteJS', repo: 'Vite' }, { owner: 'vitejs', repo: 'vite' })).toBe(true)
    expect(sameRepo({ owner: 'vitejs', repo: 'vite' }, { owner: 'vitejs', repo: 'vitest' })).toBe(false)
  })
})
