import { describe, expect, it } from 'vitest'
import { buildTree, parentPath } from '../src/github/buildTree.ts'

describe('buildTree', () => {
  it('nests files under their folders', () => {
    const tree = buildTree('demo', [
      ['README.md', 10],
      ['src/a.ts', 20],
      ['src/b.ts', 30],
      ['src/utils/c.ts', 40],
    ])

    expect(tree).toMatchObject({ path: '', name: 'demo', kind: 'dir' })
    expect(tree.children?.map((child) => child.name)).toEqual(['README.md', 'src'])
    const src = tree.children![1]
    expect(src.children?.map((child) => child.path)).toEqual(['src/a.ts', 'src/b.ts', 'src/utils'])
    expect(src.children![2].children![0]).toEqual({ path: 'src/utils/c.ts', name: 'c.ts', kind: 'file', sizeBytes: 40 })
  })

  it('merges folders that only hold one other folder', () => {
    const tree = buildTree('demo', [
      ['app/src/main/java/App.java', 1],
      ['app/src/main/java/Util.java', 1],
      ['app/build.gradle', 1],
    ])

    const app = tree.children![0]
    expect(app.name).toBe('app')
    const merged = app.children!.find((child) => child.kind === 'dir')!
    expect(merged.name).toBe('src/main/java')
    expect(merged.path).toBe('app/src/main/java')
    expect(merged.children).toHaveLength(2)
  })

  it('does not merge a folder that also holds a file', () => {
    const tree = buildTree('demo', [
      ['a/x.ts', 1],
      ['a/b/y.ts', 1],
    ])
    expect(tree.children![0].name).toBe('a')
    expect(tree.children![0].children).toHaveLength(2)
  })
})

describe('parentPath', () => {
  it('gives the folder part of a path', () => {
    expect(parentPath('src/utils/date.ts')).toBe('src/utils')
    expect(parentPath('README.md')).toBe('')
  })
})
