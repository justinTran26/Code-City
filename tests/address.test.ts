import { describe, expect, it } from 'vitest'
import { addressFor } from '../src/address.ts'
import { sampleRepo } from '../src/data/sampleRepo.ts'
import type { LoadedRepo } from '../src/types.ts'

const flask: LoadedRepo = { data: { ...sampleRepo, owner: 'pallets', repo: 'flask' }, source: 'github' }

describe('addressFor', () => {
  it('names the repo, and the selected file if there is one', () => {
    expect(addressFor(flask, null)).toBe('?repo=pallets/flask')
    expect(addressFor(flask, 'src/a b&c.py')).toBe('?repo=pallets/flask&file=src/a%20b%26c.py')
  })

  it('is empty for the sample that a visitor picked', () => {
    expect(addressFor({ data: sampleRepo, source: 'sample' }, 'README.md')).toBe('')
  })

  it('stays as it is when the sample only stands in for a repo that did not load', () => {
    expect(addressFor({ data: sampleRepo, source: 'sample', insteadOf: 'pallets/flask' }, null)).toBeNull()
    expect(addressFor({ data: sampleRepo, source: 'sample', insteadOf: 'pallets/flask' }, 'README.md')).toBeNull()
  })
})
