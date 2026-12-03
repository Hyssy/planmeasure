import { describe, expect, it } from 'vitest'
import { addRotation, rotateBox, rotateMarkups, rotatePoint, rotatedSize, rotateTakeoffs, rotateTextAnchor } from './rotate'
import { polygonAreaPt2, polygonPerimeterPt } from './geometry'

// An A3 landscape page in points
const W = 1190.55
const H = 841.89

describe('rotate', () => {
  it('adds quarter turns and wraps round', () => {
    expect(addRotation(undefined, 90)).toBe(90)
    expect(addRotation(270, 90)).toBe(0)
    expect(addRotation(0, -90)).toBe(270)
    expect(addRotation(180, 180)).toBe(0)
  })

  it('turns page corners to the right corners', () => {
    // clockwise: top-left goes to top-right
    expect(rotatePoint({ x: 0, y: 0 }, 90, W, H)).toEqual({ x: H, y: 0 })
    expect(rotatePoint({ x: W, y: 0 }, 90, W, H)).toEqual({ x: H, y: W })
    // anticlockwise: top-left goes to bottom-left
    expect(rotatePoint({ x: 0, y: 0 }, -90, W, H)).toEqual({ x: 0, y: W })
    expect(rotatePoint({ x: 10, y: 20 }, 180, W, H)).toEqual({ x: W - 10, y: H - 20 })
    expect(rotatedSize(90, W, H)).toEqual({ w: H, h: W })
    expect(rotatedSize(180, W, H)).toEqual({ w: W, h: H })
  })

  it('a turn and its reverse give back the same point', () => {
    const p = { x: 123.4, y: 567.8 }
    const once = rotatePoint(p, 90, W, H)
    const back = rotatePoint(once, -90, H, W)
    expect(back.x).toBeCloseTo(p.x, 9)
    expect(back.y).toBeCloseTo(p.y, 9)
  })

  it('lengths and areas are unchanged', () => {
    const poly = [
      { x: 100, y: 100 },
      { x: 400, y: 120 },
      { x: 380, y: 500 },
      { x: 90, y: 450 },
    ]
    for (const by of [90, 180, 270]) {
      const turned = poly.map((p) => rotatePoint(p, by, W, H))
      expect(polygonPerimeterPt(turned)).toBeCloseTo(polygonPerimeterPt(poly), 9)
      expect(polygonAreaPt2(turned)).toBeCloseTo(polygonAreaPt2(poly), 6)
    }
  })

  it('keeps boxes the right way round', () => {
    const b = rotateBox({ id: 'r', x0: 10, y0: 20, x1: 110, y1: 70 }, 90, W, H)
    expect(b).toEqual({ id: 'r', x0: H - 70, y0: 10, x1: H - 20, y1: 110 })
  })

  it('keeps text centred where it was', () => {
    const at = rotateTextAnchor({ x: 100, y: 200 }, { width: 40, height: 10 }, 90, W, H)
    // old centre (120, 205) → (H - 205, 120)
    expect(at.x + 20).toBeCloseTo(H - 205, 9)
    expect(at.y + 5).toBeCloseTo(120, 9)
  })
})

describe('rotating a sheet’s shapes', () => {
  it('turns only that sheet’s takeoffs, cut-outs included', () => {
    const list = [
      { id: 'a', sheetId: 's1', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], holes: [[{ x: 1, y: 1 }]] },
      { id: 'b', sheetId: 's2', points: [{ x: 0, y: 0 }], holes: [] },
    ]
    const out = rotateTakeoffs(list, 's1', 90, W, H)
    expect(out[0].points).toEqual([{ x: H, y: 0 }, { x: H, y: 10 }])
    expect(out[0].holes).toEqual([[{ x: H - 1, y: 1 }]])
    expect(out[1]).toBe(list[1])
  })

  it('keeps text upright and turns other markups', () => {
    const list = [
      { id: 't', sheetId: 's1', type: 'text', points: [{ x: 100, y: 200 }] },
      { id: 'r', sheetId: 's1', type: 'rectangle', points: [{ x: 0, y: 0 }, { x: 10, y: 20 }] },
    ]
    const out = rotateMarkups(list, 's1', 90, W, H, () => ({ width: 40, height: 10 }))
    expect(out[0].points[0].x).toBeCloseTo(H - 205 - 20, 9)
    expect(out[0].points[0].y).toBeCloseTo(120 - 5, 9)
    expect(out[1].points).toEqual([{ x: H, y: 0 }, { x: H - 20, y: 10 }])
  })
})
