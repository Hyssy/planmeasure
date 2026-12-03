import RotateButtons from './RotateButtons'
import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { removalSummary } from '../lib/removeSheets'
import { useShallow } from 'zustand/react/shallow'
import { usePanels } from '../panels'
import CollapsedRail, { CollapseButton } from './CollapsedRail'
import type { SheetMeta } from '../lib/pdf'
import { paperSizeFromPt } from '../lib/units'
import { isSuperseded, sheetGroups, versionNumber } from '../lib/versions'
import { sheetName, useApp, type SheetLabel, type SheetScale } from '../store'

export default function SheetList() {
  const open = usePanels((s) => s.open.sheets)
  const setPanel = usePanels((s) => s.setPanel)
  const sheets = useApp((s) => s.sheets)
  const labels = useApp((s) => s.labels)
  const labelAreas = useApp((s) => s.labelAreas)
  const tool = useApp((s) => s.tool)
  const setTool = useApp((s) => s.setTool)
  const supersedes = useApp((s) => s.supersedes)
  const [query, setQuery] = useState('')

  // each drawing once: its latest version, with earlier versions under it
  const groups = useMemo(() => sheetGroups(sheets.map((s) => s.id), supersedes), [sheets, supersedes])
  const byId = useMemo(() => new Map(sheets.map((s) => [s.id, s])), [sheets])
  const newVersions = Object.keys(supersedes).length
  const q = query.trim().toLowerCase()
  const matches = (id: string) => {
    const l = labels[id]
    return `${l?.number ?? ''} ${l?.title ?? ''} ${byId.get(id)?.fileName ?? ''}`.toLowerCase().includes(q)
  }
  const shown = q ? groups.filter((g) => matches(g.current) || g.older.some(matches)) : groups

  // one set per PDF, in the order they were opened; a drawing sits in the set of its latest version
  const files = useApp((s) => s.files)
  const sets = useMemo(() => {
    const order = [...files.map((f) => f.fileId), ...sheets.map((s) => s.fileId)].filter((id, i, a) => a.indexOf(id) === i)
    return order.map((fileId) => ({
      fileId,
      name: files.find((f) => f.fileId === fileId)?.name ?? sheets.find((s) => s.fileId === fileId)?.fileName ?? 'PDF',
      pages: sheets.filter((s) => s.fileId === fileId).map((s) => s.id),
      groups: shown.filter((g) => byId.get(g.current)?.fileId === fileId),
    }))
  }, [files, sheets, shown, byId])
  const collapsed = useCollapsedSets()
  const selecting = useSelection((s) => s.on)
  const picked = useSelection((s) => s.ids)
  const selectedSheetId = useApp((s) => s.selectedSheetId)

  // opening a sheet in a collapsed set (e.g. "Open v2") opens its set
  useEffect(() => {
    const fileId = selectedSheetId ? byId.get(selectedSheetId)?.fileId : undefined
    if (fileId) useCollapsedSets.getState().setOpen(fileId, true)
  }, [selectedSheetId, byId])

  if (!open) return <CollapsedRail side="left" label={`Sheets${sheets.length ? ` (${sheets.length})` : ''}`} onOpen={() => setPanel('sheets', true)} testId="open-sheets" />

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-neutral-300 bg-white" data-testid="sheet-panel">
      <div className="flex items-center justify-between border-b border-neutral-200 px-3 py-2">
        <span className="section-label">
          Sheets {sheets.length > 0 && <span className="font-normal">({groups.length})</span>}
        </span>
        {newVersions > 0 && (
          <span className="rounded bg-graphite px-1.5 py-0.5 text-[11px] font-medium text-chalk" data-testid="new-version-count" title="Sheets replaced by a newer version">
            {newVersions} new version{newVersions === 1 ? '' : 's'}
          </span>
        )}
        <CollapseButton side="left" label="Sheet list" onClick={() => setPanel('sheets', false)} testId="hide-sheets" />
      </div>
      {sheets.length > 0 && (
        <div className="border-b border-neutral-200 px-2 py-1.5">
          <button
            onClick={() => setTool('areas')}
            className={`w-full rounded border px-2 py-1 text-left text-xs ${tool === 'areas' ? 'border-neutral-900 bg-neutral-100 font-medium' : 'border-neutral-300 hover:bg-neutral-50'}`}
            title="Show the app where the sheet number, title and scale are on one sheet, then read that spot on every sheet"
          >
            {Object.keys(labelAreas).length ? '✓ Title-block areas set · change' : 'Names not found? Set title-block areas'}
          </button>
        </div>
      )}
      {sheets.length > 1 && (
        <div className="space-y-1.5 border-b border-neutral-200 p-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search number or title"
            aria-label="Search sheets"
            className="w-full rounded border border-neutral-300 px-2 py-1 text-sm focus:border-neutral-800 focus:outline-none"
          />
          <div className="flex items-center gap-1 text-xs whitespace-nowrap">
            {sets.length > 1 && (
              <>
                <button onClick={() => collapsed.setAll(sets.map((x) => x.fileId), false)} className="rounded px-1.5 py-0.5 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900" data-testid="collapse-all">
                  Collapse all
                </button>
                <button onClick={() => collapsed.setAll(sets.map((x) => x.fileId), true)} className="rounded px-1.5 py-0.5 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900" data-testid="expand-all">
                  Expand all
                </button>
              </>
            )}
            <button
              onClick={() => useSelection.getState().setOn(!selecting)}
              className={`ml-auto rounded border px-1.5 py-0.5 ${selecting ? 'border-neutral-800 bg-neutral-100 font-medium' : 'border-neutral-300 hover:bg-neutral-50'}`}
              title="Tick pages to remove several at once"
              data-testid="select-pages"
            >
              {selecting ? 'Done' : 'Select'}
            </button>
          </div>
        </div>
      )}
      <div className="flex-1 overflow-y-auto" data-testid="sheet-sets">
        {sets.map((set) => {
          const isOpen = !!q || !collapsed.closed.includes(set.fileId)
          const allPicked = set.pages.length > 0 && set.pages.every((id) => picked.includes(id))
          if (q && set.groups.length === 0) return null
          return (
            <section key={set.fileId} className="border-b border-neutral-200" data-testid="sheet-set">
              <div className="sticky top-0 z-10 flex items-center gap-1 bg-neutral-50 px-1.5 py-1">
                {selecting && (
                  <input
                    type="checkbox"
                    checked={allPicked}
                    onChange={() => useSelection.getState().toggleMany(set.pages, !allPicked)}
                    aria-label={`Select every page of ${set.name}`}
                    className="mx-0.5"
                  />
                )}
                <button
                  onClick={() => collapsed.setOpen(set.fileId, !isOpen)}
                  className="flex min-w-0 flex-1 items-center gap-1 rounded px-0.5 py-0.5 text-left hover:bg-neutral-100"
                  aria-expanded={isOpen}
                  title={set.name}
                  data-testid="set-toggle"
                >
                  <span className="w-3 shrink-0 text-center text-[10px] text-neutral-500" aria-hidden>{isOpen ? '▼' : '▶'}</span>
                  <span className="truncate text-xs font-bold">{set.name.replace(/\.pdf$/i, '')}</span>
                  <span className="shrink-0 text-[11px] text-neutral-500">· {set.pages.length} page{set.pages.length === 1 ? '' : 's'}</span>
                </button>
                <button
                  onClick={() => confirmRemove(set.pages, `the PDF “${set.name}”`)}
                  className="shrink-0 rounded px-1 text-sm leading-none text-neutral-500 hover:bg-neutral-200 hover:text-red-700"
                  title={`Remove ${set.name} from this project`}
                  aria-label={`Remove ${set.name} from this project`}
                  data-testid="remove-set"
                >
                  ×
                </button>
              </div>
              {isOpen && (
                <ol className="space-y-2 p-2">
                  {set.groups.map((g) => {
                    const sheet = byId.get(g.current)!
                    return <SheetItem key={sheet.id} sheet={sheet} index={sheets.indexOf(sheet)} older={g.older.map((id) => byId.get(id)!)} />
                  })}
                  {set.groups.length === 0 && <li className="px-1 text-xs text-neutral-500">Every page has a newer version, shown in a later set.</li>}
                </ol>
              )}
            </section>
          )
        })}
        {q && shown.length === 0 && <p className="p-3 text-sm text-neutral-500">No sheets match “{query}”.</p>}
      </div>
      {selecting && (
        <div className="flex items-center gap-1 border-t border-neutral-300 bg-neutral-50 px-2 py-1.5 text-xs" data-testid="selection-bar">
          <span className="flex-1">{picked.length} selected</span>
          <button onClick={() => useSelection.getState().toggleMany(picked, false)} disabled={!picked.length} className="rounded px-1.5 py-0.5 hover:bg-neutral-200 disabled:opacity-40">
            Clear
          </button>
          <button
            onClick={() => confirmRemove(picked, `${picked.length} page${picked.length === 1 ? '' : 's'}`) && useSelection.getState().setOn(false)}
            disabled={!picked.length}
            className="rounded border border-red-600 px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
            data-testid="remove-selected"
          >
            Remove…
          </button>
        </div>
      )}
    </aside>
  )
}

/** Ask, then remove pages. Says what goes with them. Returns true if removed. */
function confirmRemove(ids: string[], what: string): boolean {
  const s = useApp.getState()
  if (!ids.length) return false
  const lost = removalSummary(s, new Set(ids))
  const extras = [lost.takeoffs && `${lost.takeoffs} takeoff shape${lost.takeoffs === 1 ? '' : 's'}`, lost.markups && `${lost.markups} markup${lost.markups === 1 ? '' : 's'}`].filter(Boolean)
  const msg =
    `Remove ${what} from this project?` +
    (extras.length ? `\n\nThis also deletes ${extras.join(' and ')} drawn on ${ids.length === 1 ? 'it' : 'them'}.` : '') +
    `\n\nThis can’t be undone. The PDF file on your computer isn’t changed — open it again to add pages back.`
  if (!confirm(msg)) return false
  s.removeSheets(ids)
  useSelection.getState().toggleMany(ids, false)
  return true
}

/** Ticked pages while "Select pages" is on (this visit only). */
const useSelection = create<{ on: boolean; ids: string[]; setOn: (on: boolean) => void; toggleMany: (ids: string[], add: boolean) => void }>((set) => ({
  on: false,
  ids: [],
  setOn: (on) => set({ on, ids: [] }),
  toggleMany: (ids, add) => set((s) => ({ ids: add ? [...new Set([...s.ids, ...ids])] : s.ids.filter((x) => !ids.includes(x)) })),
}))

/** Which PDF sets are collapsed: a personal convenience, remembered in this browser. */
const COLLAPSED_KEY = 'planmeasure.collapsedSets'
const useCollapsedSets = create<{ closed: string[]; setOpen: (fileId: string, open: boolean) => void; setAll: (fileIds: string[], open: boolean) => void }>((set, get) => {
  let closed: string[] = []
  try {
    closed = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]')
  } catch {
    /* storage unavailable */
  }
  const save = (next: string[]) => {
    set({ closed: next })
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next.slice(-500)))
    } catch {
      /* storage unavailable */
    }
  }
  return {
    closed,
    setOpen: (fileId, open) => {
      const has = get().closed.includes(fileId)
      if (open && has) save(get().closed.filter((x) => x !== fileId))
      else if (!open && !has) save([...get().closed, fileId])
    },
    setAll: (fileIds, open) => save(open ? get().closed.filter((x) => !fileIds.includes(x)) : [...new Set([...get().closed, ...fileIds])]),
  }
})

function SheetItem({ sheet, index, older }: { sheet: SheetMeta; index: number; older: SheetMeta[] }) {
  const thumbnail = useApp((s) => s.thumbnails[sheet.id])
  const selected = useApp((s) => s.selectedSheetId === sheet.id)
  const selectSheet = useApp((s) => s.selectSheet)
  const scale = useApp((s) => s.scales[sheet.id])
  const detection = useApp((s) => s.detections[sheet.id])
  const label = useApp((s) => s.labels[sheet.id])
  const [editing, setEditing] = useState(false)
  const paper = paperSizeFromPt(sheet.widthPt, sheet.heightPt)
  const supersedes = useApp((s) => s.supersedes)
  const version = older.length ? versionNumber(sheet.id, supersedes) : 0
  const selecting = useSelection((s) => s.on)
  const picked = useSelection((s) => s.ids.includes(sheet.id))
  const toggle = useSelection((s) => s.toggleMany)

  return (
    <li
      className={`rounded-md border p-2 transition ${
        selecting ? (picked ? 'border-neutral-800 bg-neutral-100 ring-1 ring-neutral-800' : 'border-neutral-200 hover:border-neutral-400') : selected ? 'border-accent bg-signal-orange-4/25 ring-1 ring-accent' : 'border-neutral-200 hover:border-neutral-400'
      }`}
    >
      {version > 0 && (
        <div className="mb-1.5 flex items-center gap-1.5" data-testid="version-badge">
          <span className="rounded bg-graphite px-1.5 py-0.5 text-xs font-semibold text-chalk">v{version}</span>
          <span className="text-xs font-semibold text-neutral-800">New version</span>
        </div>
      )}
      <button
        onClick={() => (selecting ? toggle([sheet.id], !picked) : selectSheet(sheet.id))}
        className="relative block w-full text-left"
        aria-label={selecting ? `Select ${sheetName(label, index)}` : `Open ${sheetName(label, index)}`}
      >
        {selecting && (
          <input
            type="checkbox"
            readOnly
            tabIndex={-1}
            checked={picked}
            className="pointer-events-none absolute top-1 left-1 z-10 h-4 w-4"
            data-testid="sheet-check"
          />
        )}
        <div
          className="flex items-center justify-center bg-neutral-100"
          style={{ aspectRatio: `${sheet.widthPt} / ${sheet.heightPt}` }}
        >
          {thumbnail ? (
            <img src={thumbnail} alt="" className="h-full w-full border border-neutral-200 bg-white object-contain" />
          ) : (
            <span className="text-xs text-neutral-400">Loading…</span>
          )}
        </div>
      </button>

      {editing ? (
        <LabelEditor
          sheet={sheet}
          label={label}
          onDone={() => setEditing(false)}
        />
      ) : (
        <div className="mt-1.5 flex items-start gap-1">
          <button onClick={() => selectSheet(sheet.id)} className="min-w-0 flex-1 text-left">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span data-testid="sheet-number" className={`truncate font-semibold ${label?.number ? '' : 'text-neutral-400'}`}>
                {label?.number || `Sheet ${index + 1}`}
              </span>
              <span className="shrink-0 text-xs text-neutral-500">
                {paper.name ?? `${Math.round(paper.widthMm)}×${Math.round(paper.heightMm)}`}
              </span>
            </div>
            <div data-testid="sheet-title" className={`text-xs leading-snug ${label?.title ? 'text-neutral-800' : 'text-neutral-400 italic'}`}>
              {label?.title ||
                (!detection?.done
                  ? 'Reading…'
                  : detection.ocr === 'pending' || detection.ocr === 'running'
                    ? 'Reading text (OCR)…'
                    : detection.ocr === 'failed'
                      ? 'Couldn’t read this sheet'
                      : 'No title found')}
            </div>
            {label?.fromOcr && !label.edited && (label.number || label.title) && (
              <div className="text-[11px] text-accent-text">Read by OCR — please check</div>
            )}
            {label?.fromArea && !label.fromOcr && !label.edited && (
              <div className="text-[11px] text-neutral-500">From title-block areas</div>
            )}
          </button>
          <div className="flex shrink-0 items-center">
            <RotateButtons sheetId={sheet.id} size="sm" />
            <button
              onClick={() => setEditing(true)}
              className="shrink-0 rounded px-1.5 py-0.5 text-xs text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900"
              title="Edit sheet number and title"
            >
              Edit
            </button>
          </div>
        </div>
      )}

      <ScaleBadge
        scale={scale}
        multiple={(detection?.candidates.length ?? 0) > 1}
        resized={(detection?.mismatched.length ?? 0) > 0}
      />
      <div className="truncate text-xs text-neutral-500" title={sheet.fileName}>
        {sheet.fileName} · p{sheet.pageNumber}
      </div>
      {older.length > 0 && <OlderVersions sheet={sheet} older={older} />}
    </li>
  )
}

/** Earlier versions of a sheet, folded under its latest version. */
function OlderVersions({ sheet, older }: { sheet: SheetMeta; older: SheetMeta[] }) {
  const [open, setOpen] = useState(false)
  const supersedes = useApp((s) => s.supersedes)
  const selectedSheetId = useApp((s) => s.selectedSheetId)
  const selectSheet = useApp((s) => s.selectSheet)
  const thumbnails = useApp((s) => s.thumbnails)
  const unmark = useApp((s) => s.unmarkVersion)
  const compare = useApp((s) => s.setCompareRequest)
  const requestMove = useApp((s) => s.setMoveRequest)
  const withContent = useApp(useShallow((s) => older.filter((o) => s.takeoffs.some((t) => t.sheetId === o.id) || s.markups.some((m) => m.sheetId === o.id)).map((o) => o.id)))
  const previous = older[0]
  const showing = open || older.some((o) => o.id === selectedSheetId)
  return (
    <div className="mt-1.5 border-t border-neutral-200 pt-1.5">
      <div className="flex flex-wrap items-center gap-1">
        <button
          onClick={() => compare([{ newId: sheet.id, oldId: previous.id }])}
          className="rounded border border-neutral-300 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap hover:bg-neutral-100"
          data-testid="compare-previous"
        >
          Compare with v{versionNumber(previous.id, supersedes)}
        </button>
        {withContent.length > 0 && (
          <button
            onClick={() => requestMove(withContent)}
            className="rounded border border-neutral-300 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap hover:bg-neutral-100"
            title="Move the takeoffs drawn on the earlier version onto this one"
            data-testid="move-from-older"
          >
            Move takeoffs here
          </button>
        )}
        <button onClick={() => setOpen(!showing)} className="ml-auto rounded px-1 py-0.5 text-xs whitespace-nowrap text-neutral-600 hover:bg-neutral-100" aria-expanded={showing} data-testid="older-toggle">
          {showing ? '˄' : '˅'} {older.length} earlier
        </button>
      </div>
      {showing && (
        <ul className="mt-1 space-y-1">
          {older.map((o) => (
            <li key={o.id}>
              <button
                onClick={() => selectSheet(o.id)}
                className={`flex w-full items-center gap-2 rounded border px-1.5 py-1 text-left text-xs ${o.id === selectedSheetId ? 'border-accent ring-1 ring-accent' : 'border-neutral-200 hover:border-neutral-400'}`}
                data-testid="older-version"
              >
                {thumbnails[o.id] ? <img src={thumbnails[o.id]} alt="" className="h-7 w-10 border border-neutral-200 bg-white object-contain opacity-60" /> : <span className="h-7 w-10 bg-neutral-100" />}
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">v{versionNumber(o.id, supersedes)}</span> <span className="text-neutral-500">· superseded</span>
                  <span className="block truncate text-neutral-500" title={o.fileName}>
                    {o.fileName} · p{o.pageNumber}
                  </span>
                </span>
              </button>
            </li>
          ))}
          <li>
            <button onClick={() => unmark(sheet.id)} className="text-[11px] text-neutral-500 hover:text-neutral-800 hover:underline" title="Show this sheet and its previous version as two separate sheets">
              Not a new version? Separate them
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}

function LabelEditor(props: { sheet: SheetMeta; label: SheetLabel | undefined; onDone: () => void }) {
  const setLabel = useApp((s) => s.setLabel)
  const sheets = useApp((s) => s.sheets)
  const labels = useApp((s) => s.labels)
  const supersedes = useApp((s) => s.supersedes)
  const markVersions = useApp((s) => s.markVersions)
  const [number, setNumber] = useState(props.label?.number ?? '')
  const [title, setTitle] = useState(props.label?.title ?? '')
  const [versionOf, setVersionOf] = useState('')
  // a sheet with no earlier version can be marked as the new version of another current sheet
  const canLink = !supersedes[props.sheet.id]
  const candidates = canLink ? sheets.filter((s) => s.id !== props.sheet.id && !isSuperseded(s.id, supersedes)) : []
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setLabel(props.sheet.id, number, title)
    if (versionOf) markVersions([{ newId: props.sheet.id, oldId: versionOf }])
    props.onDone()
  }
  return (
    <form onSubmit={save} onKeyDown={(e) => e.key === 'Escape' && props.onDone()} className="mt-1.5 space-y-1">
      <input
        autoFocus
        value={number}
        onChange={(e) => setNumber(e.target.value)}
        placeholder="Sheet number, e.g. A-101"
        aria-label="Sheet number"
        className="w-full rounded border border-neutral-300 px-1.5 py-1 text-sm font-semibold focus:border-neutral-800 focus:outline-none"
      />
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title, e.g. Ground floor plan"
        aria-label="Sheet title"
        className="w-full rounded border border-neutral-300 px-1.5 py-1 text-xs focus:border-neutral-800 focus:outline-none"
      />
      {candidates.length > 0 && (
        <label className="block text-[11px] text-neutral-600">
          New version of another sheet?
          <select
            value={versionOf}
            onChange={(e) => setVersionOf(e.target.value)}
            className="mt-0.5 w-full rounded border border-neutral-300 px-1 py-0.5 text-xs text-neutral-800"
            data-testid="version-of"
          >
            <option value="">— no —</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {sheetName(labels[c.id], sheets.indexOf(c))} {labels[c.id]?.title ?? ''} · {c.fileName} p{c.pageNumber}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex justify-end gap-1">
        <button
          type="button"
          onClick={() => confirmRemove([props.sheet.id], `${sheetName(props.label, sheets.indexOf(props.sheet))} (${props.sheet.fileName} page ${props.sheet.pageNumber})`)}
          className="mr-auto rounded px-1.5 py-0.5 text-xs text-red-700 hover:bg-red-50"
          data-testid="remove-sheet"
        >
          Remove page
        </button>
        <button type="button" onClick={props.onDone} className="rounded px-2 py-0.5 text-xs hover:bg-neutral-200">
          Cancel
        </button>
        <button type="submit" className="rounded bg-accent px-2 py-0.5 text-xs font-medium text-graphite hover:bg-accent-hover">
          Save
        </button>
      </div>
    </form>
  )
}

function ScaleBadge(props: { scale: SheetScale | undefined; multiple: boolean; resized: boolean }) {
  const { scale, multiple, resized } = props
  const short = scale?.source === 'calibrated' ? 'Calibrated' : scale?.label.split(' (')[0]
  const [cls, text] = !scale
    ? ['bg-signal-orange-4 text-accent-text', resized ? 'Resized — calibrate' : multiple ? 'Several scales — choose' : 'No scale']
    : scale.status === 'detected'
      ? ['bg-signal-orange-4 text-accent-text', `${short} · verify`]
      : ['bg-steel-blue-4 text-graphite', `✓ ${short}`]
  return <div className={`mt-1 inline-block rounded px-1.5 py-0.5 text-xs font-medium ${cls}`}>{text}</div>
}
