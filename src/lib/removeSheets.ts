/**
 * Removing pages from a project (added by Jordan): the sheets go, with
 * everything that belongs only to them — their takeoffs, markups, scale areas,
 * labels, scales and per-sheet items. A PDF with no pages left is dropped too.
 * Sheet versions are re-linked round a removed version (v1 ← v2 ← v3, remove
 * v2 → v1 ← v3).
 */
import type { Supersedes } from './versions'

interface HasSheet {
  sheetId: string
}

export interface RemovableProject<S extends { id: string; fileId: string }, I extends { id: string; sheetId?: string }, T extends HasSheet & { itemId: string }, M extends HasSheet, R extends HasSheet> {
  sheets: S[]
  files: { fileId: string }[]
  items: I[]
  takeoffs: T[]
  markups: M[]
  scaleRegions: R[]
  supersedes: Supersedes
}

/** Re-link versions round removed sheets, then drop links to them. */
export function relinkVersions(supersedes: Supersedes, removed: Set<string>): Supersedes {
  const older = (id: string): string | undefined => {
    let o = supersedes[id]
    const seen = new Set<string>()
    while (o && removed.has(o) && !seen.has(o)) {
      seen.add(o)
      o = supersedes[o]
    }
    return o && !removed.has(o) ? o : undefined
  }
  const out: Supersedes = {}
  for (const n of Object.keys(supersedes)) {
    if (removed.has(n)) continue
    const o = older(n)
    if (o && o !== n) out[n] = o
  }
  return out
}

/** What removing these sheets would take with it (for the "are you sure?" message). */
export function removalSummary(p: { takeoffs: HasSheet[]; markups: HasSheet[] }, ids: Set<string>): { takeoffs: number; markups: number } {
  return {
    takeoffs: p.takeoffs.filter((t) => ids.has(t.sheetId)).length,
    markups: p.markups.filter((m) => ids.has(m.sheetId)).length,
  }
}

export function removeSheets<S extends { id: string; fileId: string }, I extends { id: string; sheetId?: string }, T extends HasSheet & { itemId: string }, M extends HasSheet, R extends HasSheet>(
  p: RemovableProject<S, I, T, M, R>,
  ids: Set<string>,
): RemovableProject<S, I, T, M, R> & { removedFiles: string[] } {
  const sheets = p.sheets.filter((s) => !ids.has(s.id))
  const fileIds = new Set(sheets.map((s) => s.fileId))
  const items = p.items.filter((i) => !(i.sheetId && ids.has(i.sheetId)))
  const itemIds = new Set(items.map((i) => i.id))
  return {
    sheets,
    files: p.files.filter((f) => fileIds.has(f.fileId)),
    removedFiles: p.files.filter((f) => !fileIds.has(f.fileId)).map((f) => f.fileId),
    items,
    takeoffs: p.takeoffs.filter((t) => !ids.has(t.sheetId) && itemIds.has(t.itemId)),
    markups: p.markups.filter((m) => !ids.has(m.sheetId)),
    scaleRegions: p.scaleRegions.filter((r) => !ids.has(r.sheetId)),
    supersedes: relinkVersions(p.supersedes, ids),
  }
}

/** A record keyed by sheet id, without the removed sheets. */
export function withoutKeys<V>(rec: Record<string, V>, ids: Set<string>): Record<string, V> {
  return Object.fromEntries(Object.entries(rec).filter(([k]) => !ids.has(k)))
}
