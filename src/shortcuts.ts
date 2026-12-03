/**
 * Tools and keyboard shortcuts in one place: the toolbar, the right-click menu,
 * the key handler and the "?" shortcuts list all read from here.
 */
import { create } from 'zustand'
import type { Tool } from './store'
import type { MarkupType } from './lib/markup'
import { MARKUP_TYPES } from './lib/markup'

export const TOOLS: { id: Tool; label: string; key: string; hint: string }[] = [
  { id: 'select', label: 'Select', key: 'V', hint: 'Select, change or delete shapes' },
  { id: 'pan', label: 'Pan', key: 'H', hint: 'Drag to move around the plan' },
  { id: 'calibrate', label: 'Calibrate', key: 'C', hint: 'Set the scale from a dimension you know' },
  { id: 'measure', label: 'Measure', key: 'M', hint: 'Measure a distance (not saved)' },
  { id: 'linear', label: 'Linear', key: 'L', hint: 'Take off lengths: walls, skirting, pipes' },
  { id: 'area', label: 'Area', key: 'A', hint: 'Take off areas: floors, ceilings' },
  { id: 'perimeter', label: 'Perimeter', key: 'P', hint: 'Take off the edge length of a room' },
  { id: 'count', label: 'Count', key: 'N', hint: 'Count items: lights, doors, fixtures' },
  { id: 'markup', label: 'Markup', key: 'K', hint: 'Clouds, arrows, text, highlights and more' },
]

export const TOOL_KEYS: Record<string, Tool> = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.id]))

/** In the Markup tool, number keys pick the markup type (1 = Cloud … 8 = Highlight). */
export function markupTypeForKey(key: string): MarkupType | null {
  const n = Number(key)
  return Number.isInteger(n) && n >= 1 && n <= MARKUP_TYPES.length ? MARKUP_TYPES[n - 1] : null
}

/** Every shortcut, for the "?" list. */
export const SHORTCUT_GROUPS: { title: string; rows: [string, string][] }[] = [
  { title: 'Tools', rows: TOOLS.map((t) => [t.key, t.label]) },
  {
    title: 'Drawing',
    rows: [
      ['1 / 2 / 3', 'Linear, Area, Perimeter: polygon (lines) / rectangle / freehand'],
      ['1 – 8', 'Markup: cloud, rectangle, ellipse, arrow, line, pen, text, highlight'],
      ['Enter', 'Finish the shape'],
      ['Backspace', 'Remove the last point'],
      ['Esc', 'Cancel / clear the selection'],
      ['Delete', 'Delete the selected shape or markup'],
      ['S', 'Snap on / off'],
      ['Alt or Shift (held)', 'Draw without snapping · Shift also keeps lines straight'],
    ],
  },
  {
    title: 'View',
    rows: [
      ['+ / −', 'Zoom in / out'],
      ['0', 'Fit the page'],
      ['Space + drag', 'Pan (or drag with the middle mouse button)'],
      ['R / Shift+R', 'Rotate the page right / left'],
      ['Page Down / Page Up', 'Next / previous sheet'],
      ['F', 'Focus: hide the side panels'],
      ['Right-click', 'Menu of tools and actions'],
    ],
  },
  {
    title: 'Edit',
    rows: [
      ['Ctrl+Z', 'Undo'],
      ['Ctrl+Y or Ctrl+Shift+Z', 'Redo'],
      ['?', 'This list'],
    ],
  },
]

/** Whether the shortcuts list is open. */
export const useShortcutsHelp = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))
