/**
 * Rotating a sheet by quarter turns (added by Jordan). The page is shown turned,
 * and everything drawn on it turns with it, so shapes stay on the same bit of
 * drawing. Quarter turns only swap and mirror coordinates — lengths and areas
 * are exactly the same afterwards, so quantities never change.
 *
 * Page points: origin top-left of the page as shown, x right, y down.
 */
import type { Point } from './scale'

export type QuarterTurn = 0 | 90 | 180 | 270

/** Add `by` degrees (clockwise, a multiple of 90) to a rotation. */
export function addRotation(current: number | undefined, by: number): QuarterTurn {
  return ((((current ?? 0) + by) % 360) + 360) % 360 as QuarterTurn
}

/**
 * Turn a point on a w × h page (as shown before turning) by `by` degrees
 * clockwise (90, 180 or 270), into the turned page's coordinates.
 */
export function rotatePoint(p: Point, by: number, w: number, h: number): Point {
  switch (addRotation(0, by)) {
    case 90:
      return { x: h - p.y, y: p.x }
    case 180:
      return { x: w - p.x, y: h - p.y }
    case 270:
      return { x: p.y, y: w - p.x }
    default:
      return { x: p.x, y: p.y }
  }
}

/** The page's size once turned. */
export function rotatedSize(by: number, w: number, h: number): { w: number; h: number } {
  return addRotation(0, by) % 180 === 0 ? { w, h } : { w: h, h: w }
}

/** Turn a box (x0,y0)–(x1,y1), keeping x0 ≤ x1 and y0 ≤ y1. */
export function rotateBox<T extends { x0: number; y0: number; x1: number; y1: number }>(b: T, by: number, w: number, h: number): T {
  const a = rotatePoint({ x: b.x0, y: b.y0 }, by, w, h)
  const c = rotatePoint({ x: b.x1, y: b.y1 }, by, w, h)
  return { ...b, x0: Math.min(a.x, c.x), y0: Math.min(a.y, c.y), x1: Math.max(a.x, c.x), y1: Math.max(a.y, c.y) }
}

/**
 * Text stays upright so it can be read: its block is moved so its centre lands
 * where the old centre turned to. `at` is the block's top-left.
 */
export function rotateTextAnchor(at: Point, size: { width: number; height: number }, by: number, w: number, h: number): Point {
  const c = rotatePoint({ x: at.x + size.width / 2, y: at.y + size.height / 2 }, by, w, h)
  return { x: c.x - size.width / 2, y: c.y - size.height / 2 }
}

/** Turn one sheet's takeoffs (outlines and cut-outs); other sheets' are left as they are. */
export function rotateTakeoffs<T extends { sheetId: string; points: Point[]; holes: Point[][] }>(list: T[], sheetId: string, by: number, w: number, h: number): T[] {
  return list.map((t) =>
    t.sheetId !== sheetId
      ? t
      : { ...t, points: t.points.map((p) => rotatePoint(p, by, w, h)), holes: t.holes.map((ring) => ring.map((p) => rotatePoint(p, by, w, h))) },
  )
}

/**
 * Turn one sheet's markups. Shapes turn with the page; text boxes stay upright
 * (readable) and keep their centre. `textSize` gives a text markup's box size.
 */
export function rotateMarkups<T extends { sheetId: string; type: string; points: Point[] }>(
  list: T[],
  sheetId: string,
  by: number,
  w: number,
  h: number,
  textSize: (m: T) => { width: number; height: number },
): T[] {
  return list.map((m) => {
    if (m.sheetId !== sheetId) return m
    if (m.type === 'text' && m.points.length) return { ...m, points: [rotateTextAnchor(m.points[0], textSize(m), by, w, h), ...m.points.slice(1)] }
    return { ...m, points: m.points.map((p) => rotatePoint(p, by, w, h)) }
  })
}
