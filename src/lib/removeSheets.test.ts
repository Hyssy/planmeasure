import { describe, expect, it } from 'vitest'
import { relinkVersions, removalSummary, removeSheets, withoutKeys } from './removeSheets'

const project = () => ({
  sheets: [
    { id: 'a1', fileId: 'A' },
    { id: 'a2', fileId: 'A' },
    { id: 'b1', fileId: 'B' },
  ],
  files: [{ fileId: 'A' }, { fileId: 'B' }],
  items: [
    { id: 'shared', name: 'Walls' }, // one item across all sheets
    { id: 'perA1', sheetId: 'a1' },
    { id: 'perB1', sheetId: 'b1' },
  ],
  takeoffs: [
    { id: 't1', sheetId: 'a1', itemId: 'perA1' },
    { id: 't2', sheetId: 'a2', itemId: 'shared' },
    { id: 't3', sheetId: 'b1', itemId: 'shared' },
    { id: 't4', sheetId: 'b1', itemId: 'perB1' },
  ],
  markups: [{ id: 'm1', sheetId: 'b1' }, { id: 'm2', sheetId: 'a2' }],
  scaleRegions: [{ id: 'r1', sheetId: 'b1' }],
  supersedes: { b1: 'a1' },
})

describe('removing sheets', () => {
  it('takes the sheet’s shapes, markups, scale areas and per-sheet items with it', () => {
    const out = removeSheets(project(), new Set(['b1']))
    expect(out.sheets.map((s) => s.id)).toEqual(['a1', 'a2'])
    expect(out.takeoffs.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(out.markups.map((m) => m.id)).toEqual(['m2'])
    expect(out.scaleRegions).toEqual([])
    // the shared item stays (it still has a shape on a2); b1's own item goes
    expect(out.items.map((i) => i.id)).toEqual(['shared', 'perA1'])
    expect(out.supersedes).toEqual({})
  })

  it('drops a PDF once none of its pages are left', () => {
    const out = removeSheets(project(), new Set(['b1']))
    expect(out.files).toEqual([{ fileId: 'A' }])
    expect(out.removedFiles).toEqual(['B'])
    expect(removeSheets(project(), new Set(['a1'])).removedFiles).toEqual([])
  })

  it('counts what would be lost', () => {
    expect(removalSummary(project(), new Set(['b1', 'a2']))).toEqual({ takeoffs: 3, markups: 2 })
  })

  it('re-links versions round a removed middle version', () => {
    expect(relinkVersions({ v2: 'v1', v3: 'v2' }, new Set(['v2']))).toEqual({ v3: 'v1' })
    expect(relinkVersions({ v2: 'v1', v3: 'v2' }, new Set(['v1']))).toEqual({ v3: 'v2' })
    expect(relinkVersions({ v2: 'v1', v3: 'v2' }, new Set(['v1', 'v2']))).toEqual({})
    expect(relinkVersions({ v2: 'v1', v3: 'v2' }, new Set(['v3']))).toEqual({ v2: 'v1' })
  })

  it('removes keys from per-sheet records', () => {
    expect(withoutKeys({ a1: 1, b1: 2 }, new Set(['b1']))).toEqual({ a1: 1 })
  })
})
