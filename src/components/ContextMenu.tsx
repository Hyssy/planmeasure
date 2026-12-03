/**
 * Right-click menu (added by Jordan): a list of actions, with flyout
 * sub-menus, ticks for the current choice and the keyboard shortcut beside
 * each. Closes on Escape, a click elsewhere, scrolling or choosing an action.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export type MenuEntry =
  | {
      label: string
      /** shortcut shown on the right, e.g. "Ctrl+Z" */
      keys?: string
      onSelect?: () => void
      checked?: boolean
      disabled?: boolean
      danger?: boolean
      /** a flyout sub-menu */
      children?: MenuEntry[]
      testId?: string
    }
  | 'divider'
  | { heading: string }

export default function ContextMenu(props: { x: number; y: number; entries: MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: props.x, y: props.y })

  // keep the menu on screen
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({
      x: Math.max(4, Math.min(props.x, window.innerWidth - r.width - 4)),
      y: Math.max(4, Math.min(props.y, window.innerHeight - r.height - 4)),
    })
  }, [props.x, props.y])

  useEffect(() => {
    const close = (e: Event) => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) return
      props.onClose()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        props.onClose()
      }
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('wheel', close, true)
    window.addEventListener('resize', props.onClose)
    window.addEventListener('blur', props.onClose)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('wheel', close, true)
      window.removeEventListener('resize', props.onClose)
      window.removeEventListener('blur', props.onClose)
      window.removeEventListener('keydown', key, true)
    }
  }, [props])

  return (
    <div
      ref={ref}
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50"
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      // the menu sits inside the plan in React's tree: keep its clicks from reaching the plan
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      data-testid="context-menu"
    >
      <MenuList entries={props.entries} onClose={props.onClose} />
    </div>
  )
}

function MenuList({ entries, onClose }: { entries: MenuEntry[]; onClose: () => void }) {
  const [openSub, setOpenSub] = useState<number | null>(null)
  return (
    <ul role="menu" className="min-w-52 border border-neutral-300 bg-white py-1 text-[13px] text-neutral-800">
      {entries.map((e, i) => {
        if (e === 'divider') return <li key={i} role="separator" className="my-1 h-px bg-neutral-200" />
        if ('heading' in e)
          return (
            <li key={i} className="px-3 pt-1 pb-0.5 text-[11px] font-bold text-neutral-500">
              {e.heading}
            </li>
          )
        const sub = !!e.children?.length
        return (
          <li key={i} className="relative" onPointerEnter={() => setOpenSub(sub ? i : null)}>
            <button
              role="menuitem"
              disabled={e.disabled}
              data-testid={e.testId}
              aria-haspopup={sub || undefined}
              aria-expanded={sub ? openSub === i : undefined}
              onClick={() => {
                if (sub) setOpenSub(openSub === i ? null : i)
                else {
                  onClose()
                  e.onSelect?.()
                }
              }}
              className={`flex h-7 w-full items-center gap-2 px-3 text-left whitespace-nowrap hover:bg-neutral-100 disabled:opacity-40 disabled:hover:bg-transparent ${
                e.danger ? 'text-red-700' : ''
              } ${sub && openSub === i ? 'bg-neutral-100' : ''}`}
            >
              <span className="w-3 shrink-0 text-center text-xs">{e.checked ? '✓' : ''}</span>
              <span className="flex-1">{e.label}</span>
              {e.keys && <span className="pl-4 text-xs text-neutral-500">{e.keys}</span>}
              {sub && <span className="pl-2 text-xs text-neutral-500">▶</span>}
            </button>
            {sub && openSub === i && <SubMenu entries={e.children!} onClose={onClose} />}
          </li>
        )
      })}
    </ul>
  )
}

/** A flyout to the right (or left, near the screen edge). */
function SubMenu({ entries, onClose }: { entries: MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<React.CSSProperties>({ left: '100%', top: -5 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const next: React.CSSProperties = { top: -5 }
    if (r.right > window.innerWidth - 4) next.right = '100%'
    else next.left = '100%'
    if (r.bottom > window.innerHeight - 4) next.top = -5 - (r.bottom - window.innerHeight + 8)
    setStyle(next)
  }, [])
  return (
    <div ref={ref} className="absolute" style={style}>
      <MenuList entries={entries} onClose={onClose} />
    </div>
  )
}
