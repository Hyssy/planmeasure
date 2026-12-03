/** Turn a sheet a quarter turn either way (everything drawn on it turns too). */
import { useApp } from '../store'

function Icon({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      {/* clockwise arrow round a page corner */}
      <path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.3" />
      <path d="M3 2.5v2.7h2.7" />
    </svg>
  )
}

export default function RotateButtons({ sheetId, size = 'md' }: { sheetId: string; size?: 'sm' | 'md' }) {
  const rotate = useApp((s) => s.rotateSheet)
  const cls =
    size === 'sm'
      ? 'flex h-6 w-6 items-center justify-center rounded text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900'
      : 'flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100'
  return (
    <>
      <button className={cls} onClick={() => rotate(sheetId, -90)} title="Rotate page left" aria-label="Rotate page left" data-testid="rotate-left">
        <Icon />
      </button>
      <button className={cls} onClick={() => rotate(sheetId, 90)} title="Rotate page right" aria-label="Rotate page right" data-testid="rotate-right">
        <Icon flip />
      </button>
    </>
  )
}
